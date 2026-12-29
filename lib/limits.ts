export const NAME_MAX = 120;
export const STEP_MAX = 400;
export const STEPS_MAX = 40;
export const SEARCH_QUERY_MAX = 80;

export function clampText(value: string, max: number) {
  return value.trim().slice(0, max);
}

export function graphemeLength(value: string) {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value)].length;
  }
  return [...value].length;
}

export function hasControlChars(value: string) {
  return /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
}
