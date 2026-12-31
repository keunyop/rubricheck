// Article readers can also copy these plain-text tables without JavaScript.
export const paragraphRubric = `Criterion | Max points | Description
Reasoning | 2 | Give 1 point for identifying a significant detail in the evidence and 1 more for explaining how that detail supports the claim. Give 0 for repeating the claim alone.
Claim | 1 | Make a specific point a reader could debate.
Evidence | 1 | Give a relevant quotation, observation or result the reader can check.
Total | 4 |`;

export const labDiscussionRubric = `Criterion | Max points | Description
Interpretation | 2 | Give 1 point for comparing a measured result with the expected value or pattern and 1 more for explaining what the comparison suggests about the experiment.
Limitation | 1 | Identify a specific uncertainty and explain which conclusion it limits.
Next check | 1 | Describe a follow-up check that addresses that uncertainty.
Total | 4 |`;

export function practiceRubricFor(start: string) {
  if (start === "practice-paragraph") return paragraphRubric;
  if (start === "practice-lab") return labDiscussionRubric;
  return null;
}
