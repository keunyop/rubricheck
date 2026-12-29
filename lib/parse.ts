import mammoth from "mammoth";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { createHash } from "node:crypto";
import { auditRubricSource } from "./rubricSource";
import { normalizeText } from "./uploadText";
import { verifyImageTotal } from "./imageRubricTotal";

type ParsedField = "rubric" | "assignment";
type VisionFeatureType = "DOCUMENT_TEXT_DETECTION" | "TEXT_DETECTION";

type VisionOcrClient = {
  extractText: (params: { imageContentBase64: string; field: ParsedField; signal?: AbortSignal; allowEmpty?: boolean }) => Promise<string>;
};

type ParseFileOptions = {
  field?: ParsedField;
  onVerifiedImageTotal?: (total: number) => void;
  visionOcrClient?: VisionOcrClient;
  requireMeaningfulText?: boolean;
};

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg"]);
const DEFAULT_OCR_LANGUAGE_HINTS = ["en", "ko"];
const GOOGLE_VISION_ANNOTATE_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate";
const GOOGLE_VISION_FILE_ENDPOINT = "https://vision.googleapis.com/v1/files:annotate";
const GOOGLE_VISION_TIMEOUT_MS = 20_000;
const MIN_RELIABLE_OCR_PIXELS = 50_000;
const INTUNE_MAM_HEADER = Buffer.from("MSMAMARPCRYPT", "ascii");
const OLE_COMPOUND_HEADER = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const OCR_SUPPORTED_EMBEDDED_IMAGE_TYPES = new Set([
  "image/bmp", "image/gif", "image/jpeg", "image/jpg", "image/png", "image/tiff", "image/webp",
  "image/vnd.microsoft.icon", "image/x-icon",
]);
const SAFE_VISION_ERROR_REASONS = new Set([
  "API_KEY_INVALID", "API_KEY_EXPIRED", "API_KEY_SERVICE_BLOCKED", "API_KEY_IP_ADDRESS_BLOCKED",
  "API_KEY_HTTP_REFERRER_BLOCKED", "SERVICE_DISABLED", "BILLING_DISABLED", "RATE_LIMIT_EXCEEDED", "QUOTA_EXCEEDED",
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function safeVisionReason(error: Record<string, unknown> | null): string | undefined {
  if (!Array.isArray(error?.details)) return undefined;
  for (const detail of error.details) {
    const reason = asRecord(detail)?.reason;
    if (typeof reason === "string" && SAFE_VISION_ERROR_REASONS.has(reason)) return reason;
  }
  return undefined;
}

function visionUnavailable(field: ParsedField, reason: "missing_api_key" | "network_error" | "timeout" | "provider_error" | "invalid_response", details: { httpStatus?: number; rpcCode?: number; providerReason?: string } = {}): never {
  // Provider messages, URLs and bodies can contain credentials or student content.
  console.error("GOOGLE_VISION_OCR_FAILED", { field, reason, ...details });
  throw new Error("GOOGLE_VISION_OCR_UNAVAILABLE");
}

export class FileParseValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileParseValidationError";
  }
}

function getFileExtension(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function readImageDimensions(buffer: Buffer, extension: string): { width: number; height: number } | null {
  if (extension === ".png" && buffer.length >= 24 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }

  if ((extension === ".jpg" || extension === ".jpeg") && buffer.length >= 4 &&
      buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset++; continue; }
      while (buffer[offset] === 0xff) offset++;
      const marker = buffer[offset++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > buffer.length) return null;
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) return null;
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        if (length < 7) return null;
        return { width: buffer.readUInt16BE(offset + 5), height: buffer.readUInt16BE(offset + 3) };
      }
      offset += length;
    }
  }

  return null;
}

function isClearlyTooSmallForOcr(buffer: Buffer, fileName: string): boolean {
  const dimensions = readImageDimensions(buffer, getFileExtension(fileName));
  return Boolean(dimensions && dimensions.width > 0 && dimensions.height > 0 &&
    dimensions.width * dimensions.height < MIN_RELIABLE_OCR_PIXELS);
}

function isProtectedDocx(buffer: Buffer): boolean {
  // Intune MAM prepends a NUL byte before this marker. Accept offset zero too
  // so the check is not tied to one platform's exported wrapper.
  const intuneProtected = buffer.subarray(0, INTUNE_MAM_HEADER.length).equals(INTUNE_MAM_HEADER)
    || buffer.subarray(1, INTUNE_MAM_HEADER.length + 1).equals(INTUNE_MAM_HEADER);

  // Password-encrypted OOXML packages use an OLE compound container instead
  // of the ZIP container used by an ordinary DOCX file.
  const officeEncrypted = buffer.subarray(0, OLE_COMPOUND_HEADER.length).equals(OLE_COMPOUND_HEADER);
  return intuneProtected || officeEncrypted;
}

function parseOcrLanguageHints(raw: string | undefined): string[] {
  if (!raw) {
    return DEFAULT_OCR_LANGUAGE_HINTS;
  }

  const parsed = raw
    .split(",")
    .map((hint) => hint.trim())
    .filter((hint) => hint.length > 0);

  return parsed.length > 0 ? parsed : DEFAULT_OCR_LANGUAGE_HINTS;
}

function resolveVisionFeature(field: ParsedField): VisionFeatureType {
  return field === "rubric" ? "DOCUMENT_TEXT_DETECTION" : "TEXT_DETECTION";
}

function createGoogleVisionOcrClient(image?: { buffer: Buffer; onVerifiedImageTotal: (total: number) => void }): VisionOcrClient {
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();

  const languageHints = parseOcrLanguageHints(process.env.GOOGLE_VISION_LANGUAGE_HINTS);

  return {
    async extractText({ imageContentBase64, field, signal: documentSignal, allowEmpty }) {
      if (!apiKey) visionUnavailable(field, "missing_api_key");
      const requestBody = {
        requests: [
          {
            image: { content: imageContentBase64 },
            features: [{ type: resolveVisionFeature(field) }],
            imageContext: { languageHints },
          },
        ],
      };

      let response: Response;
      let payload: Record<string, unknown> | null;
      const requestSignal = AbortSignal.timeout(GOOGLE_VISION_TIMEOUT_MS);
      const signal = documentSignal ? AbortSignal.any([documentSignal, requestSignal]) : requestSignal;
      try {
        response = await fetch(GOOGLE_VISION_ANNOTATE_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
          body: JSON.stringify(requestBody),
          signal,
        });
        // Read the body within the same deadline. Invalid bodies are service failures.
        payload = asRecord(await response.json().catch((error: unknown) => {
          if (signal.aborted) throw error;
          return null;
        }));
      } catch {
        visionUnavailable(field, signal.aborted ? "timeout" : "network_error");
      }

      if (!response.ok) {
        const providerReason = safeVisionReason(asRecord(payload?.error));
        visionUnavailable(field, "provider_error", { httpStatus: response.status, ...(providerReason ? { providerReason } : {}) });
      }

      const result = Array.isArray(payload?.responses) ? asRecord(payload.responses[0]) : null;
      if (!result) visionUnavailable(field, "invalid_response", { httpStatus: response.status });

      if (result.error) {
        const error = asRecord(result.error);
        // Per-image errors use google.rpc.Code, not HTTP status codes.
        if (error?.code === 3) {
          throw new Error("TEXT_EXTRACTION_FAILED");
        }
        visionUnavailable(field, "provider_error", { httpStatus: response.status, ...(typeof error?.code === "number" ? { rpcCode: error.code } : {}) });
      }

      const rawText = asRecord(result.fullTextAnnotation)?.text
        ?? (Array.isArray(result.textAnnotations) ? asRecord(result.textAnnotations[0])?.description : undefined) ?? "";
      if (typeof rawText !== "string") visionUnavailable(field, "invalid_response", { httpStatus: response.status });
      if (!rawText.trim() && !allowEmpty) {
        throw new Error("TEXT_EXTRACTION_FAILED");
      }

      if (image && field === "rubric") {
        const total = await verifyImageTotal(image.buffer, rawText, result);
        if (total !== undefined) image.onVerifiedImageTotal(total);
      }
      return rawText;
    },
  };
}

export async function readPdfPagesWithOcr(buffer: Buffer, pages: number[], field: ParsedField): Promise<Map<number, string>> {
  // files:annotate accepts at most five explicitly selected pages per request.
  // https://docs.cloud.google.com/vision/docs/file-small-batch
  const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY?.trim();
  if (!apiKey) visionUnavailable(field, "missing_api_key");
  // Bound the entire fallback, including all batches and response bodies.
  const signal = AbortSignal.timeout(60_000);
  const textByPage = new Map<number, string>();
  const content = buffer.toString("base64");
  for (let offset = 0; offset < pages.length; offset += 5) {
    const batch = pages.slice(offset, offset + 5);
    let response: Response;
    let payload: Record<string, unknown> | null;
    try {
      response = await fetch(GOOGLE_VISION_FILE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey },
        body: JSON.stringify({ requests: [{
          inputConfig: { content, mimeType: "application/pdf" },
          features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
          imageContext: { languageHints: parseOcrLanguageHints(process.env.GOOGLE_VISION_LANGUAGE_HINTS) },
          pages: batch,
        }] }),
        signal,
      });
      payload = asRecord(await response.json().catch((error: unknown) => {
        if (signal.aborted) throw error;
        return null;
      }));
    } catch {
      visionUnavailable(field, signal.aborted ? "timeout" : "network_error");
    }
    if (!response.ok) {
      const providerReason = safeVisionReason(asRecord(payload?.error));
      visionUnavailable(field, "provider_error", { httpStatus: response.status, ...(providerReason ? { providerReason } : {}) });
    }
    const fileResult = Array.isArray(payload?.responses) ? asRecord(payload.responses[0]) : null;
    assertPdfOcrResult(fileResult, field);
    const results = fileResult.responses;
    if (!Array.isArray(results) || results.length !== batch.length) visionUnavailable(field, "invalid_response");
    const seen = new Set<number>();
    for (let index = 0; index < results.length; index++) {
      const result = asRecord(results[index]);
      assertPdfOcrResult(result, field);
      const page = asRecord(result.context)?.pageNumber ?? batch[index];
      if (typeof page !== "number" || !batch.includes(page) || seen.has(page)) visionUnavailable(field, "invalid_response");
      seen.add(page);
      const text = asRecord(result.fullTextAnnotation)?.text
        ?? (Array.isArray(result.textAnnotations) ? asRecord(result.textAnnotations[0])?.description : undefined) ?? "";
      if (typeof text !== "string") visionUnavailable(field, "invalid_response");
      // Blank pages are valid; validate the combined document after all pages return.
      textByPage.set(page, normalizeText(cleanupOcrText(text, field)));
    }
  }
  return textByPage;
}

function assertPdfOcrResult(result: Record<string, unknown> | null, field: ParsedField): asserts result is Record<string, unknown> {
  if (!result) visionUnavailable(field, "invalid_response");
  if (result.error) {
    const error = asRecord(result.error);
    if (error?.code === 3) throw new Error("TEXT_EXTRACTION_FAILED");
    visionUnavailable(field, "provider_error", { ...(typeof error?.code === "number" ? { rpcCode: error.code } : {}) });
  }
}

type PdfTextItem = { str: string; transform: number[]; width: number };
type PdfPage = {
  pageNumber: number;
  getTextContent: (options: { normalizeWhitespace: boolean; disableCombineTextItems: boolean }) => Promise<{ items: PdfTextItem[] }>;
};

function pdfTextWithGaps(items: PdfTextItem[]): string {
  let text = "";
  let previous: PdfTextItem | undefined;
  for (const item of items) {
    if (!item.str.trim()) continue;
    if (previous) {
      if (previous.transform[5] !== item.transform[5]) text += "\n";
      else if (item.transform[4] - previous.transform[4] - previous.width > 0.5) text += " ";
    }
    text += item.str;
    previous = item;
  }
  return normalizeText(text);
}

function isPdfPageLabel(text: string): boolean {
  return /^(?:page\s*)?\d+(?:\s*(?:of|\/)\s*\d+)?$/i.test(text.trim());
}

async function parsePdf(buffer: Buffer, fileName: string, field: ParsedField, requireMeaningfulText: boolean): Promise<string> {
  const nativePages = new Map<number, string>();
  let spacedFirstPage: string | undefined;
  let pageCount: number;
  try {
    // PDF.js expects typed-array slice semantics; Node Buffer.slice() is a view.
    const result = await pdfParse(new Uint8Array(buffer), {
      pagerender: async (page: PdfPage) => {
        const content = await page.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
        let text = "";
        let lastY: number | undefined;
        for (const item of content.items) {
          text += lastY === item.transform[5] || !lastY ? item.str : "\n" + item.str;
          lastY = item.transform[5];
        }
        nativePages.set(page.pageNumber, normalizeText(text));
        if (field === "rubric" && page.pageNumber === 1) {
          spacedFirstPage = pdfTextWithGaps(content.items);
        }
        return text;
      },
    });
    pageCount = result.numpages;
    if (!Number.isInteger(pageCount) || pageCount < 1) throw new Error("PDF_PAGES_MISSING");
  } catch {
    throw new FileParseValidationError(`Invalid or unreadable PDF file: ${fileName}`);
  }
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1);
  // PDF draws adjacent cells separately. The legacy renderer can join
  // "Weightage" and "Marks" or a multiplier and a zero into a single token.
  // Use the gap-aware text only for a complete, unambiguous one-page table.
  if (pageCount === 1 && spacedFirstPage &&
      auditRubricSource(spacedFirstPage).layout === "weightage" &&
      auditRubricSource(nativePages.get(1) ?? "").kind === "unknown") {
    nativePages.set(1, spacedFirstPage);
  }
  const nativeText = normalizeText(pages.map(page => nativePages.get(page) ?? "").join("\n\n"));
  let needsFullOcr = false;
  if (requireMeaningfulText) {
    // Sparse PDF text can be just a page label over a scan. Keep that OCR hint
    // separate from validity: a short, readable rubric is still valid input.
    needsFullOcr = nativeText.length < 200;
    try { ensureMeaningfulText(nativeText, fileName); } catch { needsFullOcr = true; }
  }
  const missingPages = pages.filter(page => needsFullOcr || !nativePages.get(page)?.trim() || isPdfPageLabel(nativePages.get(page) ?? ""));
  if (missingPages.length === 0) return nativeText;
  const ocrPages = await readPdfPagesWithOcr(buffer, missingPages, field);
  const text = normalizeText(pages.map(page => {
    const native = nativePages.get(page) ?? "";
    const recognized = ocrPages.get(page);
    // A page number alone must not turn blank OCR into a successful document.
    return recognized && !isPdfPageLabel(recognized) ? recognized
      : ocrPages.has(page) && isPdfPageLabel(native) ? "" : native;
  }).join("\n\n"));
  return requireMeaningfulText ? ensureMeaningfulText(text, fileName) : text;
}

export function ensureMeaningfulText(text: string, fileName: string): string {
  void fileName;
  const trimmedText = text.trim();

  if (trimmedText.length === 0) {
    throw new Error("TEXT_EXTRACTION_FAILED");
  }

  const alphanumericMatches = trimmedText.match(/[\p{L}\p{N}]/gu) ?? [];
  const alphanumericRatio = alphanumericMatches.length / trimmedText.length;

  if (alphanumericRatio < 0.05) {
    throw new Error("TEXT_EXTRACTION_FAILED");
  }

  return text;
}

export function cleanupOcrText(text: string, field: ParsedField): string {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\u00a0/g, " ");

  if (field === "rubric") {
    return normalized
      .split("\n")
      .map((line) => line.replace(/^[ \t]*[\-*][ \t]*/, "- ").replace(/[ \t]{2,}/g, " ").trim())
      .join("\n");
  }

  return normalized
    .replace(/-\n(?=[\p{L}\p{N}])/gu, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function parseImageWithOcr(
  file: File,
  field: ParsedField,
  visionOcrClient: VisionOcrClient | undefined,
  requireMeaningfulText: boolean,
  onVerifiedImageTotal?: ParseFileOptions["onVerifiedImageTotal"],
): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const imageContentBase64 = buffer.toString("base64");
  const ocrClient = visionOcrClient ?? createGoogleVisionOcrClient(onVerifiedImageTotal ? { buffer, onVerifiedImageTotal } : undefined);
  try {
    const ocrText = await ocrClient.extractText({ imageContentBase64, field });
    const cleaned = cleanupOcrText(ocrText, field);
    const normalized = normalizeText(cleaned);
    return requireMeaningfulText ? ensureMeaningfulText(normalized, file.name) : normalized;
  } catch (error) {
    // Very small images can be valid files while no longer containing enough
    // pixel information for reliable OCR. Classify that only after OCR fails,
    // so crisp small images that do produce text remain accepted.
    if (error instanceof Error && error.message === "TEXT_EXTRACTION_FAILED" && isClearlyTooSmallForOcr(buffer, file.name)) {
      throw new Error("IMAGE_TOO_SMALL");
    }
    throw error;
  }
}

type DocxElement = {
  type: string;
  value?: string;
  children?: DocxElement[];
  contentType?: string;
  readAsBase64String?: () => Promise<string>;
};

type DocxImagePart = {
  contentType: string;
  readAsBase64String: () => Promise<string>;
};

async function parseDocx(buffer: Buffer, fileName: string, field: ParsedField, options: ParseFileOptions): Promise<string> {
  const parts: Array<string | DocxImagePart> = [];
  // Walk Mammoth's document in reading order. Raw-text extraction drops images,
  // including screenshots of entire grading tables in otherwise readable DOCX files.
  const collect = (element: DocxElement): void => {
    if (element.type === "text") parts.push(element.value ?? "");
    else if (element.type === "tab") parts.push("\t");
    else if (element.type === "image" && element.readAsBase64String) parts.push({
      contentType: element.contentType?.split(";", 1)[0].trim().toLowerCase() ?? "",
      readAsBase64String: element.readAsBase64String,
    });
    else {
      for (const child of element.children ?? []) collect(child);
      if (element.type === "paragraph") parts.push("\n\n");
    }
  };
  try {
    await mammoth.convertToHtml({ buffer }, {
      externalFileAccess: false,
      transformDocument: (document: DocxElement) => { collect(document); return document; },
      // Generated HTML is never rendered or used as extracted text.
      convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
    });
  } catch {
    throw new FileParseValidationError(`Invalid or unreadable DOCX file: ${fileName}`);
  }

  const client = options.visionOcrClient ?? createGoogleVisionOcrClient();
  const signal = AbortSignal.timeout(60_000);
  const recognized = new Map<string, string>();
  const text: string[] = [];
  let imageBytes = 0;
  for (const part of parts) {
    if (typeof part === "string") { text.push(part); continue; }
    // Cloud Vision does not accept Word-specific vector formats such as EMF.
    // A decorative or supplemental unsupported image must not discard native
    // text and successfully OCRed raster content from the rest of the DOCX.
    if (!OCR_SUPPORTED_EMBEDDED_IMAGE_TYPES.has(part.contentType)) continue;
    if (signal.aborted) visionUnavailable(field, "timeout");
    let content: string;
    try { content = await part.readAsBase64String(); }
    catch (error) {
      // Mammoth refuses external image links when externalFileAccess is false.
      // Keep that protection and ask for an export with embedded images; the
      // linked image may contain grading criteria, so silently skipping it is unsafe.
      if (error instanceof Error && error.message.startsWith("could not read external image ") &&
          error.message.endsWith("external file access is disabled")) {
        throw new Error("EXTERNAL_DOCX_IMAGE");
      }
      throw new FileParseValidationError(`Invalid or unreadable DOCX image: ${fileName}`);
    }
    const key = createHash("sha256").update(content).digest("hex");
    if (!recognized.has(key)) {
      imageBytes += Buffer.byteLength(content, "base64");
      if (recognized.size >= 50 || imageBytes > 30 * 1024 * 1024) {
        throw new FileParseValidationError(`DOCX contains too many or oversized embedded images: ${fileName}`);
      }
      // Blank decorative images are valid. Provider errors and unreadable images
      // still fail the document instead of silently grading incomplete content.
      const result = await client.extractText({ imageContentBase64: content, field, signal, allowEmpty: true });
      recognized.set(key, normalizeText(cleanupOcrText(result, field)));
    }
    const result = recognized.get(key)!;
    if (result) text.push("\n\n" + result + "\n\n");
  }
  const normalized = normalizeText(text.join(""));
  return options.requireMeaningfulText === false ? normalized : ensureMeaningfulText(normalized, fileName);
}

export async function parseFile(file: File, options: ParseFileOptions = {}): Promise<string> {
  if (file.size === 0) {
    throw new FileParseValidationError(`File is empty: ${file.name || "unnamed"}`);
  }

  const extension = getFileExtension(file.name);
  const field = options.field ?? "assignment";
  const requireMeaningfulText = options.requireMeaningfulText ?? true;

  if (extension === ".pdf") {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return parsePdf(buffer, file.name, field, requireMeaningfulText);
  }

  if (extension === ".docx") {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (isProtectedDocx(buffer)) {
      throw new Error("PROTECTED_FILE");
    }

    return parseDocx(buffer, file.name, field, options);
  }

  if (extension === ".txt") {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return normalizeText(buffer.toString("utf-8"));
  }

  if (IMAGE_EXTENSIONS.has(extension)) {
    return parseImageWithOcr(file, field, options.visionOcrClient, requireMeaningfulText, options.onVerifiedImageTotal);
  }

  throw new Error("UNSUPPORTED_FILE_TYPE");
}
