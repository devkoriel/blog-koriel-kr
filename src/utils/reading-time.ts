const HANGUL_SYLLABLES_PER_MINUTE = 500;
const WORDS_PER_MINUTE = 230;

const HANGUL_SYLLABLE = /[가-힣]/g;
const WORD = /[\p{L}\p{N}]+/gu;

/**
 * Whole minutes it takes to read `text`, never less than 1.
 *
 * Hangul is counted by syllable, because a Korean phrase is written without
 * spaces and a word count would badly undercount it. Everything else is
 * counted by word.
 */
export function readingMinutes(text: string): number {
  const syllables = text.match(HANGUL_SYLLABLE)?.length ?? 0;
  const words = text.replace(HANGUL_SYLLABLE, " ").match(WORD)?.length ?? 0;

  // One division over whole numbers, so an exact count of minutes is not
  // pushed over the edge by two rounded fractions.
  const minutes =
    (syllables * WORDS_PER_MINUTE + words * HANGUL_SYLLABLES_PER_MINUTE) /
    (HANGUL_SYLLABLES_PER_MINUTE * WORDS_PER_MINUTE);

  return Math.max(1, Math.ceil(minutes));
}
