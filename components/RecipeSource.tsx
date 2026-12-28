"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonSecondary } from "@/components/ui";
import { recipeSourceUrl, youtubeEmbedUrl } from "@/lib/recipe-link";

export function RecipeSource({ url }: { url: string | null }) {
  const t = useTranslations("recipes");
  const source = url ? recipeSourceUrl(url) : null;
  if (!source) return null;
  const embed = youtubeEmbedUrl(source);

  return (
    <section className="space-y-3">
      {embed ? (
        <div className="aspect-video overflow-hidden rounded-2xl bg-background">
          <iframe
            src={embed}
            title={t("watchVideo")}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      ) : null}
      <a href={source} target="_blank" rel="noreferrer" className={`${buttonSecondary} w-full`}>
        <Play className="h-4 w-4 fill-current" aria-hidden />
        {t("watchVideo")}
      </a>
    </section>
  );
}
