import { catalogKey } from "@/lib/gym";

type LabelTranslator = {
  (key: string): string;
  has?: (key: string) => boolean;
};

export function gymCatalogLabel(t: LabelTranslator, group: "bodyParts" | "equipments" | "muscles", value: string) {
  const key = `${group}.${catalogKey(value)}`;
  try {
    if (typeof t.has === "function" && !t.has(key)) return value;
    const translated = t(key);
    return translated === key || translated.endsWith(`.${catalogKey(value)}`) ? value : translated;
  } catch {
    return value;
  }
}
