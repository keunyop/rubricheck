import assert from "node:assert/strict";
import test from "node:test";
import { scoreCell } from "./testFixtures/imageRubric";
import { verifiedRubricText, verifyImageTotal } from "./imageRubricTotal";

const text = "Criteria\nMarks\nTOTAL\n150\n/30%";

test("re-reads a slash from PNG and JPEG cells with flat or document word coordinates", async () => {
  for (const format of ["png", "jpeg"] as const) {
    const { image, word, textAnnotations } = await scoreCell("slash", format);
    assert.equal(await verifyImageTotal(image, text, { textAnnotations }), 50);
    const words = [{ symbols: [...word.description].map(text => ({ text })), boundingBox: word.boundingPoly }];
    const pages = [{ blocks: [{ paragraphs: [{ words }] }] }];
    assert.equal(await verifyImageTotal(image, "Total marks: 150", { fullTextAnnotation: { pages } }), 50);
  }
});

test("real 150, absent strokes, and reversed strokes never trigger a correction", async () => {
  for (const glyph of ["one", "blank", "backslash"] as const) {
    const cell = await scoreCell(glyph);
    assert.equal(await verifyImageTotal(cell.image, text, cell), undefined);
  }
});

test("ambiguous totals, unreadable files and invalid OCR geometry leave original OCR untouched", async () => {
  const cell = await scoreCell();
  for (const source of ["Subtotal 150", "TOTAL\n/50", "Total 150%", "Score 150", "Total 10\n" + text, "Total 150 points awarded"]) {
    assert.equal(await verifyImageTotal(cell.image, source, cell), undefined);
  }
  assert.equal(await verifyImageTotal(Buffer.from("bad"), text, cell), undefined);
  for (const vertices of [[], [{}, {}, {}, {}], cell.word.boundingPoly.vertices.map(p => ({ ...p, x: p.x + 500 })),
    cell.word.boundingPoly.vertices.map((p, i) => i === 1 ? { ...p, y: 110 } : p)]) {
    const word = { ...cell.word, boundingPoly: { vertices } };
    assert.equal(await verifyImageTotal(cell.image, text, { textAnnotations: [{}, word] }), undefined);
  }
  for (const result of [{}, { textAnnotations: [...cell.textAnnotations, cell.word] }, { fullTextAnnotation: { pages: 1 } }]) {
    assert.equal(await verifyImageTotal(cell.image, text, result), undefined);
  }
});

test("only the verified footer changes across pages and other possible denominators", () => {
  const merged = "Write 150 words.\n\n" + text;
  assert.deepEqual(verifiedRubricText(merged, [50]), { text: merged.replace("150\n/30%", "/50\n/30%"), total: 50 });
  for (const value of [5, 25, 36, 100]) {
    assert.deepEqual(verifiedRubricText("Total: 1" + value, [value]), { text: "Total: /" + value, total: value });
  }
  for (const values of [[], [30], [50, 50]]) assert.equal(verifiedRubricText(merged, values), undefined);
  assert.equal(verifiedRubricText("Total 40\n\n" + text, [50]), undefined);
});
