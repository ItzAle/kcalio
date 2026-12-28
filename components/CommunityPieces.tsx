"use client";

import { ChevronRight, ThumbsUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  IngredientSheet,
  MacroLine,
  Modal,
  SectionLabel,
  StepSheet,
  eyebrowClass,
  formatCookMethods,
} from "@/components/ui";
import { RecipeSource } from "@/components/RecipeSource";
import { formatDateTime, formatNumber, formatRelativeTime } from "@/lib/format";
import { Link } from "@/i18n/navigation";
import { recipeTotals } from "@/lib/nutrition";
import type { CommunityRecipe } from "@/lib/social";

export function CommunityRecipeCard({
  recipe,
  username,
  voteCount,
  voted,
  canVote,
  pending,
  onOpen,
  onVote,
}: {
  recipe: CommunityRecipe;
  username: string | null;
  voteCount: number;
  voted: boolean;
  canVote: boolean;
  pending: boolean;
  onOpen: () => void;
  onVote: () => void;
}) {
  const t = useTranslations("community");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const locale = useLocale();
  const totals = recipeTotals(recipe.ingredientes);
  const methods = formatCookMethods(recipe.metodos_coccion, cookMethods);
  const published = formatRelativeTime(recipe.created_at, locale, t("justNow"));
  const publishedFull = formatDateTime(recipe.created_at, locale);

  return (
    <article className="rounded-2xl border border-line bg-surface shadow-card">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 p-2.5 text-left transition hover:bg-background">
        {recipe.imagen_url ? (
          <img src={recipe.imagen_url} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
        ) : (
          <span
            className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-background font-display text-3xl font-bold text-lime"
            aria-hidden
          >
            {recipe.nombre.slice(0, 1).toLocaleUpperCase(locale)}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className={`${eyebrowClass} block truncate`}>
            {meals(recipe.tipo_comida)} · {recipe.tiempo_min} {common("minutes")}
            {methods ? ` · ${methods}` : ""}
          </span>
          <span className="mt-1 line-clamp-2 break-words font-display text-2xl font-bold leading-tight">{recipe.nombre}</span>
          <span className="mt-1 block text-sm font-semibold text-kcal">
            {formatNumber(Math.round(totals.kcal), locale, 0)} {common("kcal")}
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
      </button>
      <div className="flex items-center justify-between gap-3 px-2.5 pb-2.5">
        <div className="min-w-0">
          {username ? (
            <Link href={`/comunidad/u/${username}`} className="block truncate text-sm font-semibold text-ink">
              {username}
            </Link>
          ) : (
            <span className="block truncate text-sm font-semibold text-muted">{t("anonymous")}</span>
          )}
          <time dateTime={recipe.created_at} title={publishedFull} className="block text-sm text-muted">
            {published}
          </time>
        </div>
        <button
          type="button"
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
            voted ? "bg-lime text-lime-ink" : "border border-line bg-background text-ink"
          }`}
          aria-pressed={voted}
          aria-label={voted ? t("unvote") : t("vote")}
          title={canVote ? (voted ? t("unvote") : t("vote")) : t("needUsername")}
          disabled={!canVote || pending}
          onClick={onVote}
        >
          <ThumbsUp className={`h-4 w-4 ${voted ? "fill-current" : ""}`} aria-hidden />
          {t("votes", { count: voteCount })}
        </button>
      </div>
    </article>
  );
}

export function CommunityRecipeModal({
  recipe,
  username,
  lines,
  voteCount,
  voted,
  canVote,
  pending,
  onVote,
  onClose,
}: {
  recipe: CommunityRecipe;
  username: string | null;
  lines: { name: string; grams: number | null }[];
  voteCount: number;
  voted: boolean;
  canVote: boolean;
  pending: boolean;
  onVote: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("community");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const recipesT = useTranslations("recipes");
  const video = useTranslations("video");
  const locale = useLocale();
  const totals = recipeTotals(recipe.ingredientes);
  const published = formatRelativeTime(recipe.created_at, locale, t("justNow"));
  const publishedFull = formatDateTime(recipe.created_at, locale);

  return (
    <Modal title={recipe.nombre} onClose={onClose}>
      <div className="space-y-5">
        <p className={eyebrowClass}>
          {meals(recipe.tipo_comida)} · {recipe.tiempo_min} {common("minutes")}
          {recipe.metodos_coccion.length > 0
            ? ` · ${formatCookMethods(recipe.metodos_coccion, cookMethods)}`
            : ""}
        </p>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            {username ? (
              <Link href={`/comunidad/u/${username}`} className="block truncate text-base font-semibold text-ink">
                {username}
              </Link>
            ) : (
              <span className="block truncate text-base font-semibold text-muted">{t("anonymous")}</span>
            )}
            <time dateTime={recipe.created_at} title={publishedFull} className="block text-sm text-muted">
              {published}
            </time>
          </div>
          <button
            type="button"
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
              voted ? "bg-lime text-lime-ink" : "border border-line bg-background text-ink"
            }`}
            aria-pressed={voted}
            aria-label={voted ? t("unvote") : t("vote")}
            title={canVote ? (voted ? t("unvote") : t("vote")) : t("needUsername")}
            disabled={!canVote || pending}
            onClick={onVote}
          >
            <ThumbsUp className={`h-4 w-4 ${voted ? "fill-current" : ""}`} aria-hidden />
            {t("votes", { count: voteCount })}
          </button>
        </div>
        {recipe.imagen_url ? (
          <img src={recipe.imagen_url} alt={recipe.nombre} className="aspect-[4/3] w-full rounded-2xl object-cover" />
        ) : null}
        <RecipeSource url={recipe.enlace} />
        <MacroLine
          kcal={Math.round(totals.kcal)}
          proteinas={totals.proteinas}
          hidratos={totals.hidratos}
          grasas={totals.grasas}
        />
        <section>
          <SectionLabel>{video("ingredients")}</SectionLabel>
          <div className="mt-2">
            <IngredientSheet items={lines} />
          </div>
        </section>
        <section>
          <SectionLabel>{recipesT("steps")}</SectionLabel>
          <div className="mt-2">
            <StepSheet steps={recipe.preparacion} />
          </div>
        </section>
      </div>
    </Modal>
  );
}
