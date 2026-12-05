export const TEST_NAMES = {
  big_five: "Big Five",
  mbti: "MBTI",
  enneagram: "Enneagram",
  disc: "DISC",
  anatomy_of_love: "Anatomy of Love",
  other: "Other",
} as const;

export type TestId = keyof typeof TEST_NAMES;
export type OtherTestId = Exclude<TestId, "big_five">;

export const TEST_IDS = Object.keys(TEST_NAMES) as TestId[];

export function isTestId(x: unknown): x is TestId {
  return typeof x === "string" && x in TEST_NAMES;
}

export function uploadHeading(test: TestId) {
  if (test === "big_five") return "Upload your Big Five result";
  if (test === "other") return "Add another result";
  return `Add your ${TEST_NAMES[test]} result`;
}

export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/** Free tests linked from the upload modal. "Other" has none. */
export const TEST_LINKS: Partial<Record<TestId, string>> = {
  mbti: "https://www.16personalities.com/free-personality-test",
  enneagram: "https://www.truity.com/test/enneagram-personality-test",
  disc: "https://www.truity.com/test/disc-personality-test",
  anatomy_of_love:
    "https://theanatomyoflove.com/relationship-quizzes/helen-fishers-personality-test/",
};
