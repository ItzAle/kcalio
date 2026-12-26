"use client";

import { Check, Link2, Sparkles, ThumbsUp, Users, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatNumber } from "@/lib/format";

const DEMO_KCAL = 520;
const DEMO_PROTEIN = 42;
const DEMO_CARBS = 28;
const DEMO_FAT = 18;
const PLAN_KCAL = [690, 710, 680] as const;

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function useCycle(length: number, ms: number, enabled: boolean) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!enabled || length < 2) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % length);
    }, ms);
    return () => window.clearInterval(timer);
  }, [enabled, length, ms]);

  return index;
}

function MacroBars({ active }: { active: boolean }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const items = [
    { label: t("kcal"), value: formatNumber(DEMO_KCAL, locale, 0), width: "78%", tone: "bg-kcal" },
    { label: t("protein"), value: `${formatNumber(DEMO_PROTEIN, locale, 0)} ${t("grams")}`, width: "70%", tone: "bg-protein" },
    { label: t("carbs"), value: `${formatNumber(DEMO_CARBS, locale, 0)} ${t("grams")}`, width: "46%", tone: "bg-carbs" },
    { label: t("fat"), value: `${formatNumber(DEMO_FAT, locale, 0)} ${t("grams")}`, width: "36%", tone: "bg-fat" },
  ];

  return (
    <ul className="mt-3 grid grid-cols-2 gap-2">
      {items.map((item) => (
        <li key={item.label} className="min-w-0 rounded-xl bg-background px-2.5 py-2">
          <div className="flex min-w-0 items-baseline justify-between gap-2">
            <span className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-wide text-muted">
              {item.label}
            </span>
            <span className="shrink-0 font-display text-xl font-bold leading-none">{item.value}</span>
          </div>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-line">
            <span
              className={`block h-full rounded-full ${item.tone} ${active ? "landing-bar" : ""}`}
              style={{ width: item.width }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function HeroDemo() {
  const t = useTranslations("landing");
  const common = useTranslations("common");
  const locale = useLocale();
  const reduced = usePrefersReducedMotion();
  const phase = useCycle(3, 2600, !reduced);
  const showRecipe = reduced || phase === 2;
  const analyzing = !reduced && phase === 1;
  const ingredients = [
    { name: t("demoIng1"), grams: t("demoIng1g") },
    { name: t("demoIng2"), grams: t("demoIng2g") },
    { name: t("demoIng3"), grams: t("demoIng3g") },
    { name: t("demoIng4"), grams: t("demoIng4g") },
  ];

  return (
    <div
      className="landing-float relative min-w-0 overflow-hidden rounded-[1.75rem] border border-line bg-surface p-3 shadow-card sm:p-4"
      aria-label={t("demoAria")}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-line bg-background px-3 py-2.5">
        <Link2 className="h-4 w-4 shrink-0 text-lime" aria-hidden />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{t("demoLink")}</p>
        <span className="shrink-0 rounded-xl bg-lime px-2.5 py-1 text-xs font-bold text-lime-ink">
          {analyzing ? t("demoAnalyzing") : showRecipe ? t("demoAnalyze") : t("demoPaste")}
        </span>
      </div>

      <div className={`mt-4 transition duration-500 ${showRecipe ? "opacity-100" : "opacity-55"}`}>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("demoMeal")}</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-3xl font-bold leading-tight">{t("demoRecipe")}</h2>
          <p className="shrink-0 text-sm font-semibold text-muted">{t("demoTime")}</p>
        </div>
        <MacroBars active={showRecipe} />
        <ul className="mt-3 overflow-hidden rounded-2xl border border-line bg-background">
          {ingredients.map((item, index) => (
            <li
              key={item.name}
              className="landing-stagger flex items-center justify-between gap-3 border-t border-line px-3 py-2.5 first:border-t-0"
              style={{ animationDelay: `${index * 80}ms` }}
            >
              <span className="min-w-0 break-words text-sm font-semibold">{item.name}</span>
              <span className="shrink-0 font-display text-xl font-bold leading-none text-kcal">
                {formatNumber(Number(item.grams), locale, 0)}
                <span className="ml-1 text-xs font-semibold text-muted">{common("grams")}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {analyzing ? (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-2xl border border-lime/40 bg-background/90 px-3 py-2 text-sm font-semibold backdrop-blur">
          <span className="landing-pulse mr-2 inline-block h-2 w-2 rounded-full bg-lime" aria-hidden />
          {t("demoAnalyzing")}
        </div>
      ) : null}
    </div>
  );
}

export function VideoDemo() {
  const t = useTranslations("landing");
  return (
    <div className="min-w-0 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lime text-lime-ink">
          <Video className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("demoPaste")}</p>
          <p className="break-words font-semibold">{t("demoLink")}</p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl bg-background p-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("demoMeal")}</p>
        <p className="mt-1 font-display text-2xl font-bold leading-none">{t("demoRecipe")}</p>
        <p className="mt-2 text-sm text-muted">
          {t("demoIng1")} · {t("demoIng2")} · {t("demoIng3")}
        </p>
      </div>
    </div>
  );
}

export function AiDemo() {
  const t = useTranslations("landing");
  const meals = useTranslations("meals");
  const reduced = usePrefersReducedMotion();
  const phase = useCycle(2, 2800, !reduced);
  const showResult = reduced || phase === 1;

  return (
    <div className="min-w-0 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="h-4 w-4 text-lime" aria-hidden />
        {t("aiTitle")}
      </div>
      <div className="mt-4 space-y-2">
        <div className="rounded-2xl bg-background px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("aiMealLabel")}</p>
          <p className="mt-1 font-semibold">{meals("comida")}</p>
        </div>
        <div className="rounded-2xl bg-background px-3 py-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{t("aiIdeaLabel")}</p>
          <p className="mt-1 font-semibold">{t("aiIdeaValue")}</p>
        </div>
      </div>
      <div
        className={`mt-3 rounded-2xl border border-lime/40 bg-lime/15 px-3 py-3 transition duration-500 ${
          showResult ? "translate-y-0 opacity-100" : "translate-y-2 opacity-40"
        }`}
      >
        <p className="break-words font-display text-2xl font-bold leading-tight">{t("aiResult")}</p>
      </div>
    </div>
  );
}

export function ShoppingDemo() {
  const t = useTranslations("landing");
  const reduced = usePrefersReducedMotion();
  const phase = useCycle(2, 2400, !reduced);
  const added = reduced || phase === 1;

  return (
    <div className="min-w-0 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card">
      <ul className="space-y-2">
        <li className="flex items-center justify-between gap-2 rounded-2xl bg-background px-3 py-2.5">
          <span className="min-w-0 break-words font-semibold">{t("shopItemHave")}</span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-kcal">
            <Check className="h-4 w-4" aria-hidden />
            {t("shopHave")}
          </span>
        </li>
        {[t("shopItemNeed1"), t("shopItemNeed2")].map((item) => (
          <li
            key={item}
            className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 transition duration-500 ${
              added ? "bg-lime text-lime-ink" : "bg-background"
            }`}
          >
            <span className="min-w-0 break-words font-semibold">{item}</span>
            <span className="shrink-0 text-sm font-semibold">{t("shopNeed")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PlanDemo() {
  const t = useTranslations("landing");
  const locale = useLocale();
  const common = useTranslations("common");
  const reduced = usePrefersReducedMotion();
  const selected = useCycle(3, 2200, !reduced);
  const options = [t("planOpt1"), t("planOpt2"), t("planOpt3")];

  return (
    <div className="min-w-0 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("planMeal")}</p>
      <ul className="mt-3 space-y-2">
        {options.map((option, index) => {
          const active = reduced ? index === 0 : selected === index;
          return (
            <li
              key={option}
              className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 transition duration-300 ${
                active ? "bg-lime text-lime-ink" : "bg-background"
              }`}
            >
              <span className="min-w-0">
                <span className="block break-words font-semibold">{option}</span>
                <span className={`text-sm ${active ? "text-lime-ink/80" : "text-muted"}`}>
                  {formatNumber(PLAN_KCAL[index], locale, 0)} {common("kcal")}
                </span>
              </span>
              {active ? <span className="shrink-0 text-sm font-bold">{t("planChosen")}</span> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CommunityDemo() {
  const t = useTranslations("landing");
  const reduced = usePrefersReducedMotion();
  const phase = useCycle(2, 2600, !reduced);
  const following = reduced || phase === 1;

  return (
    <div className="min-w-0 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-background">
            <Users className="h-4 w-4 text-lime" aria-hidden />
          </span>
          <p className="min-w-0 truncate font-semibold">{t("communityAuthor")}</p>
        </div>
        <span
          className={`rounded-2xl px-3 py-1.5 text-sm font-semibold transition ${
            following ? "bg-lime text-lime-ink" : "border border-line bg-background"
          }`}
        >
          {t("communityFollow")}
        </span>
      </div>
      <p className="mt-4 break-words font-display text-2xl font-bold leading-tight">{t("communityRecipe")}</p>
      <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted">
        <ThumbsUp className="h-4 w-4 text-lime" aria-hidden />
        {t("communityVotes")}
      </p>
    </div>
  );
}
