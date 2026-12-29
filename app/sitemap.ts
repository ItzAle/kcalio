import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site";

const locales = ["es", "en"] as const;
const publicPaths = ["", "/login", "/registro", "/terminos", "/privacidad", "/cookies", "/aviso-legal", "/ayuda"];

export default function sitemap(): MetadataRoute.Sitemap {
  return locales.flatMap((locale) =>
    publicPaths.map((path) => ({
      url: `${SITE_ORIGIN}/${locale}${path}`,
      lastModified: new Date("2026-12-29"),
      changeFrequency: path === "" ? "weekly" : "monthly",
      priority: path === "" ? 1 : path.startsWith("/login") || path.startsWith("/registro") ? 0.6 : 0.5,
    })),
  );
}
