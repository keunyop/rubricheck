import assert from "node:assert/strict";
import test from "node:test";
import { canReuseScoringBasis, listedTable, reviewFirstRowImage, reviewScoreMismatch } from "./rubricScoreReview";

test("the first marks row alone can explain an incomplete image, never a scoring basis", () => {
  const page = "Report (2-3 pages) | TOTAL MARKS: 60\nASSESSMENT CRITERIA\n1. Approach\nDESCRIPTION\nExplain why.\nMARKS\n12.5";
  assert.deepEqual(reviewFirstRowImage(page), { reason: "first_row_only", weights: [12.5], total: 60 });
  assert.equal(listedTable(page), undefined);
  for (const other of [
    page + "\n2. Findings\nDescription\nDiscuss.\nMarks\n47.5",
    page.replace("12.5", "60"), page.replace("12.5", "62"), page.replace("12.5", "0"),
    page.replace("12.5", "12.5%"), page.replace("MARKS\n12.5", "Points earned\n12.5"),
    page.replace("1. Approach", "2. Approach"), page.replace("DESCRIPTION", "2. Analysis\nDESCRIPTION"),
    page.replace("Explain why.", "Scaled to 60"), page.replace("Explain why.", "Bonus available"),
    page.replace("Explain why.", "12 marks for each section"), page.replace("Explain why.", "2. Findings"),
    page.replace("TOTAL MARKS:", "Course weight:"), page.replace("60", "60%"),
    page.replace("Explain why.", "Total marks: 12.5"), page + "\nTotal 60",
  ]) assert.equal(reviewFirstRowImage(other), undefined, other);
});

const sheet = [
  "Criteria", "Possible Points", "Grade", "Points Earned",
  "Design (200 words)", "12.5", "Prototype", "7.5", "Testing", "10", "Total", "25",
].join("\n");
const levels = "Level 3\nStrong\nLevel 2\nFair\nLevel 1\nWeak\nMarks";
const titles = "1. Design\n(25%)\n2. Testing (35%)\n3. Reflection\nand discussion\n(20%)";

test("only complete additive tables with identifiable rows qualify for listed scoring", () => {
  const table = "Criteria\n" + levels + "\n" + titles + "\nTOTAL 100";
  assert.deepEqual(listedTable(table)?.labels, ["design", "testing", "reflection and discussion"]);
  assert.ok(listedTable(sheet));
  for (const source of [
    table.replace("TOTAL", "4. Missing weight\nTOTAL"), table.replace("2. Testing", "4. Testing"),
    sheet.replace("Prototype", "Testing"), sheet.replace("Prototype", "3. Prototype"),
    sheet.replace("Prototype", "Prototype 8 points"), sheet + "\nTOTAL 100",
    ...["Bonus 5", "Optional assignment", "Extra credit", "Select one", "Drop lowest", "Page 1 of 2", "Continued", "Next page", "Missing criterion", "Penalty 2 points", "Scaled to 100"].map(s => table + "\n" + s),
  ]) assert.equal(listedTable(source), undefined, source);
});

test("a trailing weighted row cannot turn a complete table into a partial estimate or a false correction", () => {
  const header = "Course share (15%)\nCriteria\n" + levels + "\n";
  const rows = "1. Methods (30%)\n2. Evidence (30%)\n3. Conclusions (30%)\n";
  for (const last of ["References (10%)", "4.References (10%)", "References\n(10%)", "References 10%", "(10%)"]) {
    for (const table of [header + rows + last + "\nTotal 100",
      "Criteria\nTotal Marks 100\n" + rows + last + "\n" + levels + "\nTotal\nDescriptors\n100"]) {
      assert.equal(listedTable(table), undefined, last);
      assert.equal(reviewScoreMismatch(table, true), undefined, last);
    }
  }
  assert.deepEqual(listedTable(header + rows + "Total 100")?.weights, [30, 30, 30]);
});

test("possible and earned columns distinguish numeric rows from prose and trailing instructions", () => {
  const expected = { reason: "points", weights: [12.5, 7.5, 10], total: 25 };
  assert.deepEqual(reviewScoreMismatch(sheet + "\nNotes\n1. Use 12 point type.", false), expected);
  assert.deepEqual(reviewScoreMismatch(sheet.replace("Grade\n", "").replace("Total\n25", "Total: 25"), false), expected);
  for (const changed of [
    sheet.replace("25", "30"), sheet.replace("Points Earned", "Target"), sheet + "\nTotal 30",
    sheet.replace("12.5", "12.5\n11"), sheet + "\nBonus 5 points", sheet + "\nChoose any two",
    sheet + "\nTotal is capped at 25", sheet + "\nScaled to 25", sheet.replace("10", "0"),
  ]) assert.equal(reviewScoreMismatch(changed, false), undefined);
});

test("reuse only estimates that still match every source row and both totals", () => {
  const source = "Criteria\n" + levels + "\n1.Design (30%)\n2.Testing (30%)\n3.Reflection (30%)\nTotal 100";
  const saved = { total_score: 90, listed_basis: { unit: "percent" as const, listed_total: 90, stated_total: 100 },
    criteria: ["Design", "Testing", "Reflection"].map(name => ({ name, max_score: 30, description: name })) };
  assert.equal(canReuseScoringBasis(source, saved), true);
  assert.equal(canReuseScoringBasis(source.replace("Total", "References (10%)\nTotal"), saved), false);
  assert.equal(canReuseScoringBasis(source.replace("Testing", "Evidence"), saved), false);
  assert.equal(canReuseScoringBasis(source, { ...saved, listed_basis: { ...saved.listed_basis, stated_total: 120 } }), false);
  assert.equal(canReuseScoringBasis(source, { ...saved, listed_basis: undefined }), false);
});

test("row and column order, wrapped headings and a detached OCR footer yield the same percentage check", () => {
  const pdf = "Course share (15%)\nCriteria\n" + levels + "\n" + titles + "\nTOTAL 100";
  const screenshots = "Criteria\nTotal Marks 100\n" + titles + "\n" + levels + "\nTOTAL\nMore descriptors\n100";
  for (const source of [pdf, screenshots]) {
    assert.deepEqual(reviewScoreMismatch(source, true), { reason: "percent", weights: [25, 35, 20], total: 100 });
    for (const changed of [source.replace("20%", "40%"), source.replace("2. Testing", "4. Testing"),
      source.replace("Marks\n", "Rating\n"), source.replace("35%", "20-35%"), source + "\nPenalty 2 points"]) {
      assert.equal(reviewScoreMismatch(changed, true), undefined);
    }
  }
  assert.equal(reviewScoreMismatch(screenshots.replace("Total Marks 100", "Notes"), true), undefined);
});

test("a possible slash recognition error requests verification without rewriting any digits", () => {
  const image = "Criteria\nPoor (1)\nFair (2)\nGood (3)\nMarks\nAnalysis\nEvidence\nTotal\n136\n/20%";
  assert.deepEqual(reviewScoreMismatch(image, true), { reason: "image_total", total: 136 });
  assert.equal(reviewScoreMismatch(image, false), undefined);
  for (const changed of [image.replace("136", "/36"), image.replace("/20%", "20%"), image.replace("(2)", "")]) {
    assert.equal(reviewScoreMismatch(changed, true), undefined);
  }
});
