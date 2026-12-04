import type { LetterMoment } from "./prompt";

// The letter's language, read from the moments' scripts (spec 007). Pure.
//
// A script with one main language names it, and the request asks for that
// language. Latin and Cyrillic are shared by many languages: the model
// chooses which one, and the check only holds the letter to the script.
// Any other script decides nothing.

export type LetterLanguage =
  | { script: "Hangul"; name: "Korean" }
  | { script: "Kana"; name: "Japanese" }
  | { script: "Han"; name: "Chinese" }
  | { script: "Latin"; name: null }
  | { script: "Cyrillic"; name: null };

type Script = LetterLanguage["script"];

const LANGUAGES: Record<Script, LetterLanguage> = {
  Hangul: { script: "Hangul", name: "Korean" },
  Kana: { script: "Kana", name: "Japanese" },
  Han: { script: "Han", name: "Chinese" },
  Latin: { script: "Latin", name: null },
  Cyrillic: { script: "Cyrillic", name: null },
};

const SCRIPTS: [Script, RegExp][] = [
  ["Hangul", /\p{Script=Hangul}/u],
  ["Kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ["Han", /\p{Script=Han}/u],
  ["Latin", /\p{Script=Latin}/u],
  ["Cyrillic", /\p{Script=Cyrillic}/u],
];

const words = new Intl.Segmenter(undefined, { granularity: "word" });

// Quoted phrases keep their own language, so they don't vote
const QUOTED =
  /"[^"\n]*"|“[^”\n]*”|„[^“”\n]*[“”]|«[^»\n]*»|「[^」\n]*」|『[^』\n]*』/g;

// How many words a text has, quoted ones included. Japanese and Chinese
// don't put spaces between words, so splitting on spaces would count a whole
// letter as one.
export function countWords(text: string): number {
  return [...words.segment(text)].filter((s) => s.isWordLike).length;
}

// The words of a text, without numbers, punctuation or quoted phrases
export function wordsOf(text: string): string[] {
  return [...words.segment(text.replace(QUOTED, " "))]
    .filter((s) => s.isWordLike)
    .map((s) => s.segment);
}

// The script most of a text's words are written in, or null. Han words are
// Japanese next to kana and Korean next to Hangul.
export function scriptOf(text: string): Script | null {
  const counts = new Map<Script, number>();
  for (const word of wordsOf(text)) {
    const script = SCRIPTS.find(([, pattern]) => pattern.test(word[0]))?.[0];
    if (script) counts.set(script, (counts.get(script) ?? 0) + 1);
  }
  const han = counts.get("Han") ?? 0;
  if (han && counts.has("Kana")) {
    counts.set("Kana", counts.get("Kana")! + han);
    counts.delete("Han");
  } else if (han && counts.has("Hangul")) {
    counts.set("Hangul", counts.get("Hangul")! + han);
    counts.delete("Han");
  }
  let most: Script | null = null;
  for (const [script, count] of counts) {
    if (!most || count > counts.get(most)!) most = script;
  }
  return most;
}

// The language most of the month's moments are written in. Moments without
// words don't vote; a tie goes to the most recent moment's.
export function letterLanguage(
  moments: readonly LetterMoment[],
): LetterLanguage | null {
  const votes = new Map<Script, { count: number; latest: number }>();
  for (const { text, createdAt } of moments) {
    const script = scriptOf(text);
    if (!script) continue;
    const vote = votes.get(script) ?? { count: 0, latest: 0 };
    votes.set(script, {
      count: vote.count + 1,
      latest: Math.max(vote.latest, createdAt),
    });
  }
  let best: Script | null = null;
  for (const [script, vote] of votes) {
    const top = best && votes.get(best)!;
    if (
      !top ||
      vote.count > top.count ||
      (vote.count === top.count && vote.latest > top.latest)
    ) {
      best = script;
    }
  }
  return best && LANGUAGES[best];
}
