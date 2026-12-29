export const SITE_NAME = "FATFIT";
export const SITE_ORIGIN = "https://fatfit.es";
export const HELP_EMAIL = "help@fatfit.es";
export const SOCIAL_HANDLE = "FatFitApp";
export const X_URL = "https://x.com/FatFitApp";
export const INSTAGRAM_URL = "https://www.instagram.com/FatFitApp";

export const LEGAL_PATHS = [
  "/terminos",
  "/privacidad",
  "/cookies",
  "/aviso-legal",
  "/ayuda",
] as const;

export type LegalPath = (typeof LEGAL_PATHS)[number];

export function isLegalPath(pathname: string): pathname is LegalPath {
  return (LEGAL_PATHS as readonly string[]).includes(pathname);
}
