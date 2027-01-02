// Keep the TXT preview count identical to the server's extracted text.
export function normalizeText(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Unknown length (e.g. PDF) is distinct from a TXT with no usable content.
export async function uploadedTextLength(files: File[]): Promise<number | undefined> {
  if (files.length !== 1 || !/\.txt$/i.test(files[0].name)) return undefined;
  return normalizeText(await files[0].text()).length;
}
