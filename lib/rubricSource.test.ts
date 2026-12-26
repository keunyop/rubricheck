import assert from "node:assert/strict";
import test from "node:test";

import { auditRubricSource } from "./rubricSource";
import { structureRubric } from "./rubricStructuring";

// Newly authored examples exercise layouts, independent of captured submissions.
const lmsSource = [
  "Instructions: Explain the design decisions and cite reliable sources.",
  "Criteria\tRatings\tPts",
  ...[["Design", 12], ["Testing", 18], ["Discussion EXTRA CREDIT", 10]].map(([name, maximum]) => [
    `This criterion is linked to a Learning Outcome ${name}`,
    `${maximum} pts`, "Excellent", "Assess the quality of the work.", `${maximum} pts`,
  ].join("\n")),
  "This criterion is linked to a Learning Outcome Team awareness",
  "Explain who benefits from the design.", "threshold: 3 pts", "4 pts", "Mastery", "3 pts", "Developing", "--",
  "Total Points: 40",
].join("\n");

const weightageSource = [
  "Criteria and rating levels",
  "(0) Not shown", "(1) Starting", "(2) Developing", "(3) Meets", "(4) Weightage Marks Total Marks",
  "1. Measurements", "Compare readings across both trials.", "3.5 0",
  "2. Explanation", "Describe a plausible source of variation.", "2.5", "0",
  "Total marks (/24 marks) 0",
].join("\n");

test("explicit 0–4 weightage columns produce exact maxima without model or stale cache", async () => {
  const audit = auditRubricSource(weightageSource);
  assert.equal(audit.kind, "scored");
  assert.equal(audit.layout, "weightage");
  assert.deepEqual(audit.rowMaxima, [14, 10]);
  assert.deepEqual(audit.statedTotals, [24]);
  const result = await structureRubric(weightageSource, {
    cacheIdentity: {userIdType:"emailhash",userIdValue:"test"},
    cacheRedisOverride: {
      get: async () => { assert.fail("should not override an explicit table with a cached extraction"); },
      set: async () => { assert.fail("should not cache an offline result"); },
      incr: async () => {},
    },
    modelCaller: async () => { assert.fail("should not call the model"); },
  });
  assert.equal(result.total_score, 24);
  assert.deepEqual(result.criteria.map(row => row.name), ["Measurements","Explanation"]);
  assert.match(result.criteria[0].description,/Compare readings across both trials/);
  assert.match(result.criteria[0].description,/Developing/);
});

test("weightage extraction defers tables without explicit columns or a coherent blank-score total", () => {
  for (const variant of [
    weightageSource.replace("Weightage Marks", "Marks"),
    weightageSource.replace("(3) Meets", "(2) Meets"),
    weightageSource.replace("/24 marks", "/28 marks"),
    weightageSource.replace("3.5 0", "3.5 6"),
    weightageSource.replace("2. Explanation", "3. Explanation"),
    weightageSource + "\nLate submission: deduct 5 points.",
  ]) {
    assert.equal(auditRubricSource(variant).kind, "unknown");
  }
});

test("LMS terminal Pts cells determine weights, preserving unscored ratings and supporting instructions", () => {
  const result = auditRubricSource(lmsSource);
  assert.equal(result.kind, "scored");
  assert.equal(result.rubric?.total_score, 40);
  assert.deepEqual(result.rubric?.criteria.map(row => row.max_score), [12, 18, 10]);
  assert.equal(result.rubric?.adjustments, undefined);
  assert.match(result.rubric!.criteria[0].description, /cite reliable sources/);
  assert.match(result.rubric!.criteria.at(-1)!.description, /who benefits/);
  assert.equal(result.rubric?.criteria.length, 3);
});

test("LMS mixed-case labels, multi-rating rows and alternate unscored markers preserve score semantics", () => {
  for (const unscored of ["--", "—", "N/A"]) {
    const source = lmsSource.replace("12 pts\nExcellent", "12 pts\nExcellent\n6 pts\nSatisfactory\n0 pts\nMissing")
      .replace("--\nTotal", `${unscored}\nTotal`).replaceAll("This criterion", "THIS CRITERION");
    const result = auditRubricSource(source);
    assert.equal(result.rubric?.total_score, 40);
    assert.deepEqual(result.rowMaxima, [12, 18, 10]);
  }
});

test("identical scored rows are never deduplicated into a false source conflict", () => {
  const row = "This criterion is linked to a Learning Outcome Reflection\n10 pts\nExcellent\nAssess reflection.\n10 pts";
  const source = `Criteria\tRatings\tPts\n${row}\n${row}\nTotal Points: 20`;
  assert.equal(auditRubricSource(source).kind, "unknown");
});

test("ambiguous LMS point cells defer to extraction instead of inventing row maxima", () => {
  const source = lmsSource.replace("18 pts\nThis criterion", "\nThis criterion");
  // There is still a rating of 18, but the actual points cell is text.
  assert.equal(auditRubricSource(source).kind, "unknown");
});

test("independent LMS section totals never become a false overall points conflict", () => {
  const source = "Criteria Ratings Pts\nReport\nThis criterion is linked to a Learning Outcome Evidence\n5 pts\nExcellent\n5 pts\nTotal Points:5\nPresentation\nThis criterion is linked to a Learning Outcome Delivery\n5 pts\nExcellent\n5 pts\nTotal Points:5\nOverall total:10";
  assert.equal(auditRubricSource(source).kind, "unknown");
});

test("percentage row maxima preserve general descriptions and unscored completion requirements", () => {
  const source = [
    "General Description: Reflect critically using specific examples.", "Strong (70-100%)", "Pass (40-69%)",
    "Research (35%)", "Use credible sources.", "25-35 marks", "/35",
    "Analysis (45%)", "Explain the evidence.", "30-45 marks", "/45",
    "Style (20%)", "Write clearly.", "/20", "AI declaration: Complete Y/N; state any tools used.",
  ].join("\n");
  const result = auditRubricSource(source);
  assert.equal(result.rubric?.total_score, 100);
  assert.deepEqual(result.rowMaxima, [35, 45, 20]);
  assert.match(result.rubric!.criteria[0].description, /General Description/);
  assert.match(result.rubric!.criteria[2].description, /AI declaration/);
  assert.equal(result.rubric!.criteria.length, 3);
});

test("mismatched percentage maxima defer rather than silently correcting weights", () => {
  assert.equal(auditRubricSource("A (60%)\n/60\nB (40%)\n/30").kind, "unknown");
  assert.equal(auditRubricSource("A (60%)\n/60\nB (30%)\n/30").kind, "unknown");
  assert.equal(auditRubricSource("Research(60%)\n/60\nWriting(40%)\n/40\nOverall total: 100\nThe raw grade is converted to a final mark out of 20.\nTotal\n20").kind, "unknown");
});

test("whole-assessment grade bands retain one shared maximum and all dimensions", () => {
  for (const scale of [20, 30]) {
    const source = `Reasoning | Source use | Clarity\nF\n0-${scale / 2}\nWeak reasoning and evidence.\nC\n${scale / 2 + 0.5}-${scale - 3}\nSound reasoning.\nA\n${scale - 2.5}-${scale}\nStrong reasoning, credible sources and clear prose.`;
    const result = auditRubricSource(source);
    assert.equal(result.kind, "holistic");
    assert.equal(result.rubric?.total_score, scale);
    assert.equal(result.rubric?.criteria.length, 1);
    assert.equal(result.rubric?.criteria[0].max_score, scale);
    assert.equal(result.rubric?.criteria[0].description, source);
  }
});

test("overlapping grade ranges are not treated as a reliable holistic scale", () => {
  assert.equal(auditRubricSource("F\n0-10\nC\n8-15\nA\n14-20").kind, "unknown");
  assert.equal(auditRubricSource("Each criterion uses the following scale.\nMaximum points\nF\n0-8\nC\n9-15\nA\n16-20").kind, "unknown");
  assert.equal(auditRubricSource("Research (60%)\nF\n0-8\nC\n9-15\nA\n16-20").kind, "unknown");
  assert.equal(auditRubricSource("Score Reasoning, Evidence, and Clarity separately using this scale for each criterion. Each criterion is worth 20 marks.\nF\n0-8\nC\n9-15\nA\n16-20").kind, "unknown");
});

test("cropped slash-cell scoring returns incomplete without inventing missing rows", async () => {
  for (const [maxima, total] of [[[2, 3], 20], [[1, 1, 2], 12]] as const) {
    const source = `Criterion Score\n${maxima.map(value => `Visible criterion\n/${value}`).join("\n")}\nOverall Score\n/${total}`;
    const audit = auditRubricSource(source);
    assert.equal(audit.kind, "incomplete");
    assert.deepEqual(audit.rowMaxima, maxima);
    assert.equal(auditRubricSource(`Strong\n1 point\nNeeds improvement\n0.5 points\n${source}`).kind, "incomplete");
    await assert.rejects(structureRubric(source, {
      cacheRedisOverride: null,
      modelCaller: async () => { assert.fail("source incompleteness should be detected before model use"); },
    }), /RUBRIC_INCOMPLETE/);
  }
  assert.equal(auditRubricSource("Part A /2\nPart B /3\nTotal 20").kind, "unknown");
  assert.equal(auditRubricSource("Report\n/20\nPresentation\n/30\nOverall Score\n/100").kind, "unknown");
  assert.equal(auditRubricSource("Criterion Score\nResearch\n/5\nWriting 10 points\nStyle\n/5\nOverall Score\n/20").kind, "unknown");
});

test("explicit numeric penalties and bonuses defer to extraction so adjustment rules are preserved", () => {
  for (const rule of ["Deduct 5 points if no bibliography is provided.", "Late submission: 10% penalty per day.", "Bonus 3 points for the optional appendix.", "Penalty:\nDeduct\n5 points for missing references."]) {
    assert.equal(auditRubricSource(`${lmsSource}\n${rule}`).kind, "unknown");
    assert.equal(auditRubricSource(`Reasoning and presentation\nF\n0-8\nC\n9-15\nA\n16-20\n${rule}`).kind, "unknown");
    assert.equal(auditRubricSource(`Research (60%)\n/60\nWriting (40%)\n/40\n${rule}`).kind, "unknown");
  }
});

test("contradictory numbered tables require independent explicit totals and never rescale row weights", async () => {
  const source = "Total points for the assignment is 25 points.\nMAXIMUM POINTS\n1\nQuestion\n4\nChoose a clear question.\n2\nEvidence\n4\nSupport your reasoning.\n3\nConclusion\n4\nAnswer your question.\nTOTAL\n12";
  const audit = auditRubricSource(source);
  assert.equal(audit.kind, "points_conflict");
  assert.deepEqual(audit.rowMaxima, [4, 4, 4]);
  assert.deepEqual(audit.statedTotals?.sort((a, b) => a - b), [12, 25]);
  await assert.rejects(structureRubric(source, {
    cacheRedisOverride: null,
    modelCaller: async () => { assert.fail("source conflict should be detected before model use"); },
  }), /RUBRIC_POINTS_CONFLICT/);
  assert.equal(auditRubricSource(source.replace("TOTAL\n12", "")).kind, "unknown");
  const sections = "Report\nMaximum points\n1\nClarity\n4\n2\nEvidence\n6\nTotal\n10\nPresentation\nMaximum points\n1\nDelivery\n5\n2\nSlides\n5\nTotal\n10\nOverall total: 20";
  assert.equal(auditRubricSource(sections).kind, "unknown", "independent section totals must not be mistaken for source conflicts");
});

test("deterministic supported layouts succeed without a provider and can be cached", async () => {
  let stored: unknown;
  const result = await structureRubric(lmsSource, {
    cacheIdentity: { userIdType: "customer", userIdValue: "synthetic-layout" },
    cacheRedisOverride: { get: async () => null, set: async (_key, value) => { stored = JSON.parse(value); }, incr: async () => 1 },
    modelCaller: async () => { assert.fail("supported scoring layout should not need a provider"); },
  });
  assert.deepEqual(result, stored);
  assert.equal(result.total_score, 40);
});

test("unsupported model source-error claims retry and remain technical failures", async () => {
  let calls = 0;
  await assert.rejects(structureRubric("Reasoning and evidence are required.", {
    cacheRedisOverride: null,
    modelCaller: async () => { calls++; return { source_validation: { status: "incomplete" }, criteria: [] }; },
  }), /RUBRIC_STRUCTURE_FAILED/);
  assert.equal(calls, 2);
});

test("genuine model quotations cannot turn a section subtotal into a whole-rubric input conflict", async () => {
  const source = "Overall total: 30 points.\nReport\nReasoning maximum 8 points.\nEvidence maximum 12 points.\nTable total: 20 points.\nPresentation maximum 10 points.";
  let calls = 0;
  await assert.rejects(structureRubric(source, {
    cacheRedisOverride: null,
    modelCaller: async () => {
      calls++;
      return { criteria: [], source_validation: {
        status: "points_conflict", total: { points: 30, quote: "Overall total: 30 points." },
        rows: [{ points: 8, quote: "Reasoning maximum 8 points." }, { points: 12, quote: "Evidence maximum 12 points." }],
        table_total: { points: 20, quote: "Table total: 20 points." },
      } };
    },
  }), /RUBRIC_STRUCTURE_FAILED/);
  assert.equal(calls, 2);
});

test("a complete pasted points table reconciles source cells without model arithmetic", async () => {
  const table = ["Criterion | Max points | Description", "Evidence | 12.5 | Cite the observations.",
    "Design | 7.5 | Explain the method.", "Total | 20 |"];
  for (const source of [table.join("\n"), table.map(line => line.replaceAll(" | ", "\t").replace(/ \|$/, "\t")).join("\n"),
    [table[0], "--- | --- | ---", ...table.slice(1)].map(line => "| " + line.replace(/ \|$/, "") + " |").join("\n")]) {
    const result = await structureRubric(source, { cacheRedisOverride: null, modelCaller: async () => assert.fail("unexpected model call") });
    assert.deepEqual(result.criteria.map(row => row.max_score), [12.5, 7.5]);
    assert.equal(result.total_score, 20);
    assert.equal(result.criteria[1].description, "Explain the method.");
  }
  for (const source of [table.join("\n").replace("20", "100"), table.join("\n") + "\nLate penalty: 2 points",
    table.join("\n").replace("Explain the method.", "Deduct five points for a late submission."),
    table.join("\n").replace("Design", "Bonus"), table.join("\n").replace("Design", "Evidence"),
    table.join("\n").replace("Max points", "Earned points"), table.slice(0, 3).join("\n")]) {
    assert.equal(auditRubricSource(source).rubric, undefined);
  }
});

test("a final maximum column is read by its header, with the same strict source checks", async () => {
  const table = ["Criterion | Description | Maximum marks", "Evidence | Cite the observations. | 12.5",
    "Design | Explain the method. | 7.5", "Total | | 20"];
  const selectedRows = [
    "Criterion | Description | Maximum marks", "Evidence | Only the best two rows count. | 10",
    "Analysis | Explain the reasoning. | 10", "Design | Explain the design. | 10", "Total | | 30",
  ].join("\n");
  assert.equal(auditRubricSource(selectedRows).rubric, undefined);
  const ordinaryTsv = ["Criterion\tDescription\tMaximum marks", "Evidence\tSelect relevant evidence. Use the best example.\t12.5",
    "Style\tChoose a precise verb.\t7.5", "Total\t\t20"].join("\n");
  const result = await structureRubric(ordinaryTsv, { cacheRedisOverride: null, modelCaller: async () => assert.fail("unexpected model call") });
  assert.deepEqual(result.criteria.map(row => row.max_score), [12.5, 7.5]);
  for (const source of [table.join("\n"), table.map(line => "| " + line + " |").join("\n")]) {
    const audit = auditRubricSource(source);
    assert.equal(audit.layout, "points_table");
    assert.equal(audit.rubric?.total_score, 20);
    assert.deepEqual(audit.rubric?.criteria.map(row => [row.name, row.description, row.max_score]), [
      ["Evidence", "Cite the observations.", 12.5], ["Design", "Explain the method.", 7.5],
    ]);
    for (const ambiguous of [source.replace("20", "25"), source.replace("Maximum marks", "Earned marks"),
      source.replace("Total | | 20", "Total | after conversion | 20"), source.replace("Design", "Subtotal"),
      source.replace("Explain the method.", "Deduct two points if the method is missing."),
      source.replace("Cite the observations.", "Count only the best row."),
      source.replace("Explain the method.", "The final score is capped at 15."),
      source.replace("Explain the method.", "Choose between the two criteria."),
      source.replace("7.5", ""), source.replace("Design", "Evidence")]) {
      assert.equal(auditRubricSource(ambiguous).rubric, undefined);
    }
  }
});

test("point table headers and footer alone do not establish an additive policy for source conflicts", () => {
  const table = ["Criterion | Max points | Description", "Reasoning | 12.5 | Explain the claim.", "Organization | 7.5 | Connect the paragraphs.", "Total | 30 |"];
  for (const source of [table.join("\n"), table.map(line => line.replaceAll(" | ", "\t").replace(/ \|$/, "\t")).join("\n"),
    [table[0], "--- | --- | ---", ...table.slice(1)].map(line => "| " + line.replace(/ \|$/, "") + " |").join("\n")]) {
    const result = auditRubricSource(source);
    assert.equal(result.kind, "unknown");
    assert.equal(result.rubric, undefined);
  }
  for (const source of [
    table.join("\n").replace("30", "0"), table.join("\n").replace("12.5", "0"),
    table.join("\n").replace("12.5", "9".repeat(400)), table.join("\n").replace("Organization", "Reasoning"),
    table.join("\n").replace("Connect the paragraphs.", ""), table.slice(0, 3).join("\n"),
    table.join("\n").replace("Max points", "Earned points"),
    table.join("\n").replace("Explain the claim.", "Deduct 2 points for missing references."),
    table.join("\n").replace("Explain the claim.", "The raw score is converted to a mark out of 100."),
    table.join("\n") + "\n" + table.join("\n"),
    "Criterion | Max points | Description\nReasoning | 10 | Choose any two criteria.\nOrganization | 10 | Choose any two criteria.\nEvidence | 10 | Choose any two criteria.\nTotal | 20 |",
    "Criterion | Max points | Description\nReasoning | 10 | 전체 점수 상한은 15점입니다.\nEvidence | 10 | 선택 기준의 설명입니다.\nTotal | 15 |",
  ]) assert.equal(auditRubricSource(source).kind, "unknown");
});

test("explicitly unscored rows remain supporting requirements in a verified maximum-points table", () => {
  const table = "Criterion | Description | Max points\nEvidence | Cite a source. | 12.5\nFormatting | Include a cover sheet. | 0\nDesign | Describe the method. | 7.5\nTotal marks: 20";
  const rubric = auditRubricSource(table).rubric;
  assert.equal(rubric?.total_score, 20);
  assert.deepEqual(rubric?.criteria.map(row => row.max_score), [12.5, 7.5]);
  assert.match(rubric!.criteria[1].description, /Supporting requirements.*\nFormatting: Include a cover sheet\./);
  for (const ambiguous of [
    table.replace("marks: 20", "marks: 19"),
    table.replace("marks: 20", "marks after conversion: 20"),
    table.replace("marks: 20", "marks: 0"),
    table.replace(" | 0\n", " | \n"),
    table.replace(" | 0\n", " | --\n"),
    table.replace("12.5", "0").replace("7.5", "0"),
    table.replace("Include a cover sheet.", "Deduct 1 point if a cover sheet is missing."),
    table.replace("Include a cover sheet.", "Only the best two rows count."),
  ]) assert.equal(auditRubricSource(ambiguous).rubric, undefined);
});

test("three explicitly named columns are independently mapped in every order", async () => {
  const headings = ["Criterion", "Max points", "Description"];
  const orders = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const rows = [
    ["Evidence", "12.5", "Cite the observations."],
    ["Design", "7.5", "Explain the method."],
    ["Cover sheet", "0", "Attach a cover sheet."],
  ];
  for (const order of orders) {
    const pipe = (row: string[]) => order.map(index => row[index]).join(" | ");
    const tsv = (row: string[]) => order.map(index => row[index]).join("\t");
    const bordered = (row: string[]) => "| " + pipe(row) + " |";
    for (const source of [
      [pipe(headings), ...rows.map(pipe), "Total marks: 20"].join("\n"),
      [tsv(headings), ...rows.map(tsv), "Grand total: 20"].join("\n"),
      [bordered(headings), "| --- | --- | --- |", ...rows.map(bordered), bordered(["Total", "20", ""])].join("\n"),
    ]) {
      const result = await structureRubric(source, {
        cacheRedisOverride: null,
        modelCaller: async () => assert.fail("unambiguous columns and total should be interpreted deterministically"),
      });
      assert.equal(result.total_score, 20);
      assert.deepEqual(result.criteria.map(row => [row.name, row.max_score]), [["Evidence", 12.5], ["Design", 7.5]]);
      assert.equal(result.criteria[0].description, "Cite the observations.");
      assert.match(result.criteria[1].description, /Explain the method/);
      assert.match(result.criteria[1].description, /Cover sheet: Attach a cover sheet/);
    }
  }
});

test("reordered points tables never guess at missing cells, totals or score adjustments", () => {
  const source = [
    "Description | Criteria | Maximum marks",
    "Cite observations. | Evidence | 12.5",
    "Describe the method. | Design | 7.5",
    "Total marks: 20",
  ].join("\n");
  for (const ambiguous of [
    source.replace("marks: 20", "marks: 25"),
    source.replace("Maximum marks", "Earned points"),
    source.replace("Description", "Criteria"),
    source.replace("Describe the method. | Design", "Describe the method. | Evidence"),
    source.replace("Describe the method. | Design", "Describe the method. | Bonus"),
    source.replace("Describe the method.", "Deduct two points if missing."),
    source.replace("Describe the method.", "Only the best row counts."),
    source.replace("Describe the method.", "The score is capped at 15."),
    source.replace("Describe the method.", "The raw score is converted to a mark out of 100."),
    source.replace("Describe the method. |", "|"),
    source.replace(" | 7.5", ""),
    source.replace("Total marks: 20", "Total | 20"),
    source.replace("Total marks: 20", "| Total | 20"),
    source.replace("Total marks: 20", "note | Total | 20"),
    source.replace("Total marks: 20", "20 | Total |"),
    source.replace("Total marks: 20", "Sub total: 20"),
    source.replace("Total marks: 20", "Total after conversion: 20"),
    source.split("\n").slice(0,-1).join("\n"),
    "Maximum marks\tCriteria\tDescription\n12.5\tEvidence\tCite observations.\n7.5\tDesign\tDescribe the method.\n20\tTotal",
    source.replace("Describe the method.", "The total points for the assessment is 30."),
    source.replace("Describe the method.", "Overall total: 30."),
    "Description\tCriterion\tMax points\n\tInserted description\tShifted criterion\t10\nTotal points: 10",
    "Description\tCriterion\tMax points\nState a clear argument.\tThesis\t10\t\nTotal points: 10",
    "Description\tCriterion\tMax points\t\nState a clear argument.\tThesis\t10\nTotal points: 10",
    "Description | Criterion | Max points\n| State a clear argument. | Thesis | 10\nTotal points: 10",
    "Description | Criterion | Max points\nState a clear argument. | Thesis | 10 |\nTotal points: 10",
    "| Description | Criterion | Max points |\nState a clear argument. | Thesis | 10\nTotal points: 10",
    "Description | Criterion | Max points\nState a clear argument.\tThesis\t10\nTotal points: 10",
    "Description\tCriterion\tMax points\nState a clear argument. | Thesis | 10\nTotal points: 10",
    "Description | Criterion | Max points\nState a clear argument. | Thesis | 10\n\tTotal points: 10",
  ]) assert.equal(auditRubricSource(ambiguous).kind, "unknown", ambiguous);
});
