import sharp from "sharp";

// A synthetic score cell, independent of fonts installed on the test host.
export async function scoreCell(glyph: "slash" | "one" | "backslash" | "blank" = "slash", format: "png" | "jpeg" = "png") {
  const strokes = { slash: "M10 0L2 24", one: "M1 6L7 1V24", backslash: "M2 0L10 24", blank: "" };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="150">' +
    '<rect width="100%" height="100%" fill="white"/><path stroke="black" d="M0 88h240 M0 122h240 M150 88v34"/>' +
    '<g transform="translate(166 93)" fill="none" stroke="black" stroke-width="3">' +
    '<path d="' + strokes[glyph] + ' M25 2H15L14 12Q26 7 25 18Q24 26 14 21"/>' +
    '<ellipse cx="35" cy="12" rx="5" ry="10"/></g></svg>';
  const image = await sharp(Buffer.from(svg)).toFormat(format).toBuffer();
  const vertices = [{ x: 166, y: 93 }, { x: 208, y: 93 }, { x: 208, y: 117 }, { x: 166, y: 117 }];
  const word = { description: "150", boundingPoly: { vertices } };
  return { image, word, textAnnotations: [{ description: "TOTAL\n150" }, word] };
}
