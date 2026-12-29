import sharp from "sharp";

// Vision sometimes joins a leading slash to the denominator as the digit 1.
// Only inspect an isolated maximum in a TOTAL row, never a score or a weight.
const footer = /^[ \t]*(?:grand[ \t]+)?total(?:[ \t]+(?:marks|points|score))?[ \t]*[:=]?[ \t]*(?:\r?\n[ \t]*)?(1[1-9]\d{0,2})[ \t]*\r?$/gim;

function candidate(text: string) {
  const matches = [...text.matchAll(footer)];
  if (matches.length !== 1 || (text.match(/^[ \t]*(?:grand[ \t]+)?total\b/gim)?.length ?? 0) !== 1) return;
  return matches[0];
}

type Vertex = { x?: number; y?: number };
type Word = { description?: string; boundingPoly?: { vertices?: Vertex[] } };
type DocumentWord = { symbols?: { text?: string }[]; boundingBox?: Word["boundingPoly"] };
type VisionResult = { textAnnotations?: Word[]; fullTextAnnotation?: {
  pages?: { blocks?: { paragraphs?: { words?: DocumentWord[] }[] }[] }[];
} };

function wordBox(result: VisionResult, value: string) {
  // The first text annotation represents the entire page.
  const words = result.textAnnotations?.slice(1).filter(word => word.description === value);
  if (words?.length) return words.length === 1 ? words[0].boundingPoly : undefined;
  // Document OCR can supply only the nested word/symbol representation.
  let found: DocumentWord | undefined;
  for (const page of result.fullTextAnnotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const word of paragraph.words ?? []) {
          if (word.symbols?.map(s => s.text).join("") !== value) continue;
          if (found) return;
          found = word;
        }
      }
    }
  }
  return found?.boundingBox;
}

// Check the ink itself, independently of the OCR label. Follow the first
// connected glyph down the page. A slash is a narrow, straight descending
// stroke. A vertical stem, flag, base or touching neighbor is ambiguous.
function isSlash(pixels: Buffer, width: number, height: number, threshold: number): boolean {
  const centers: number[] = [];
  const widths: number[] = [];
  let digitRows = 0;
  let ended = false;
  const ink = (value: number) => value < threshold;
  for (let y = 0; y < height; y++) {
    const row = pixels.subarray(y * width, (y + 1) * width);
    const left = row.findIndex(ink);
    if (left < 0 || left > height * 0.58) {
      if (centers.length) ended = true;
      continue;
    }
    if (ended) return false;
    let right = left + 1;
    while (right < width && ink(row[right])) right++;
    if (row.subarray(right + 1).some(ink)) digitRows++;
    centers.push((left + right - 1) / 2);
    widths.push(right - left);
  }
  const n = centers.length;
  if (n < 10 || n < height * 0.7 || digitRows < n * 0.5 || Math.max(...widths) > n * 0.26) return false;
  const top = centers[0], bottom = centers[n - 1];
  const slope = (top - bottom) / (n - 1);
  if (slope < 0.2 || slope > 0.65 || bottom > n * 0.23) return false;
  return centers.every((x, i) => Math.abs(x - (top - slope * i)) <= Math.max(1, n * 0.055));
}

/** Read only the original word rectangle. No second OCR call or disk copy. */
export async function verifyImageTotal(image: Buffer, text: string, result: unknown): Promise<number | undefined> {
  const value = candidate(text)?.[1];
  if (!value) return;
  try {
    const vertices = wordBox(result as VisionResult, value)?.vertices;
    if (!vertices) return;
    return await readDenominator(image, value, vertices);
  } catch {
    // Unsupported or unreadable geometry must not turn usable OCR into a failure.
    return;
  }
}

async function readDenominator(image: Buffer, value: string, vertices: Vertex[]) {
  if (!Array.isArray(vertices) || vertices.length !== 4 ||
      !vertices.every(p => p && Number.isInteger(p.x ?? 0) && Number.isInteger(p.y ?? 0))) return;
  const xs = vertices.map(p => p.x ?? 0), ys = vertices.map(p => p.y ?? 0);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, height = Math.max(...ys) - top;
  if (left < 0 || top < 0 || height < 10 || height > 512 || width < height * 0.75 ||
      width > height * value.length || xs[1] <= xs[0] || ys[2] <= ys[1] ||
      Math.abs(ys[0] - ys[1]) > height * 0.1 || Math.abs(xs[0] - xs[3]) > height * 0.1) return;
  const input = sharp(image, { limitInputPixels: 25_000_000 });
  const meta = await input.metadata();
  if ((meta.format !== "jpeg" && meta.format !== "png") || (meta.orientation ?? 1) !== 1 ||
      left + width > meta.width || top + height > meta.height) return;
  const pixels = await input.extract({ left, top, width, height }).flatten({ background: "white" }).greyscale().raw().toBuffer();
  // A thin anti-aliased stroke can disappear between pixel centers.
  if (isSlash(pixels, width, height, 150) || isSlash(pixels, width, height, 180)) return Number(value.slice(1));
}

export function verifiedRubricText(text: string, verified: number[]) {
  if (verified.length !== 1) return;
  const match = candidate(text);
  if (!match || Number(match[1].slice(1)) !== verified[0]) return;
  const index = match.index + match[0].lastIndexOf(match[1]);
  return { text: text.slice(0, index) + "/" + text.slice(index + 1), total: verified[0] };
}
