import assert from "node:assert/strict";
import test from "node:test";
import { reviewScoreMismatch } from "./rubricScoreReview";

const sheet = [
  "Criteria", "Possible Points", "Grade", "Points Earned",
  "Design (200 words)", "12.5", "Prototype", "7.5", "Testing", "10", "Total", "25",
].join("\n");
const levels = "Level 3\nStrong\nLevel 2\nFair\nLevel 1\nWeak\nMarks";
const titles = "1. Design\n(25%)\n2. Testing (35%)\n3. Reflection\nand discussion\n(20%)";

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
