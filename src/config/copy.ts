export const LANDING_COPY = {
  headline: "Rubric Checker for Essays and Assignments",
  subtitle: {
    A: "Bring your own rubric or use general criteria to get started.",
    B: "Check your draft against the rubric and find your next revision priorities.",
  },
} as const;

export type CopyVariant = keyof typeof LANDING_COPY.subtitle;

function resolveCopyVariant(rawVariant: string | undefined): CopyVariant {
  const normalized = rawVariant?.trim().toUpperCase();
  return normalized === "B" ? "B" : "A";
}

const activeCopyVariant = resolveCopyVariant(process.env.NEXT_PUBLIC_COPY_VARIANT);

export const ACTIVE_LANDING_COPY = {
  headline: LANDING_COPY.headline,
  subtitle: LANDING_COPY.subtitle[activeCopyVariant],
  variant: activeCopyVariant,
} as const;
