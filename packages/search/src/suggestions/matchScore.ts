const wordBreak = /[\s.,;:()/-]+/;

/**
 * How well a name fits what was typed, for the order of suggestions that are found equally often.
 * 3: the name is the text, also when something between brackets follows, as in "koopman (voc)";
 * 2: the name starts with the text; 1: every typed word starts a word of the name; 0: otherwise.
 */
export function matchScore(names: readonly string[], typed: string): number {
  const text = normalize(typed);
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return 0;
  }
  return Math.max(0, ...names.map((name) => {
    const normalized = normalize(name);
    if (normalized === text || normalized.startsWith(`${text} (`)) {return 3;}
    if (normalized.startsWith(text)) {return 2;}
    const parts = normalized.split(wordBreak);
    return words.every((word) => parts.some((part) => part.startsWith(word))) ? 1 : 0;
  }));
}

/** The first name in which every typed word starts a word */
export function findMatchingName(names: readonly string[], typed: string): string | undefined {
  return names.find((name) => matchScore([name], typed) > 0);
}

const normalize = (text: string) => text.trim().toLowerCase();
