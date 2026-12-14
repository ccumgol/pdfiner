// A Google font as a line stores it: the family, plus the weight when it is
// not the regular one ("Noto Sans KR" or "Noto Sans KR:700"). Keeping both in
// one string lets every font cache, asset and on-screen face tell weights
// apart without knowing about them. Family names never hold ":".

export const REGULAR_WEIGHT = 400;
/** The weights Google Fonts can offer, lightest first. */
export const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
export type FontWeight = (typeof FONT_WEIGHTS)[number];

export type WebFontRef = { readonly family: string; readonly weight: FontWeight };

const isWeight = (n: number): n is FontWeight => (FONT_WEIGHTS as readonly number[]).includes(n);

/** The stored form of `family` in `weight`. */
export function webFontKey(family: string, weight: number): string {
  return weight === REGULAR_WEIGHT || !isWeight(weight) ? family : `${family}:${weight}`;
}

/** Family and weight of a stored Google font (a bad weight reads as regular). */
export function parseWebFont(key: string): WebFontRef {
  const at = key.lastIndexOf(":");
  if (at < 0) return { family: key, weight: REGULAR_WEIGHT };
  const weight = Number(key.slice(at + 1));
  return { family: key.slice(0, at), weight: isWeight(weight) ? weight : REGULAR_WEIGHT };
}
