const QUANTITY_PREFIX =
  /^(?:(?:\d+(?:[.,]\d+)?)\s*(?:kg|g|gr|gramos?|l|lt|litros?|ml|cl|ud|uds|u|unidades?|paquetes?|packs?)?\s*(?:de\s+)?)+/i;

export function stripAccents(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

export function normalizeSearchQuery(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return "";
  const withoutAccents = stripAccents(trimmed);
  const withoutQuantity = withoutAccents.replace(QUANTITY_PREFIX, "").trim();
  return (withoutQuantity || withoutAccents).replace(/\s+/g, " ");
}

export function supermarketKey(value: string) {
  return stripAccents(value.trim().toLowerCase()).replace(/[^a-z0-9]+/g, "");
}

export function isMercadonaName(value: string) {
  return supermarketKey(value) === "mercadona";
}
