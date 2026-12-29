"use client";

import { BookOpen, CalendarDays, ChevronRight, Dumbbell, Gift, PenLine, ShoppingCart, Sparkles, Users, Video } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { CardGridSkeleton, cardClass, eyebrowClass, formatCookMethods, mutedText } from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { DATA_EVENT, openVideoModal } from "@/lib/events";
import { parseRecetas } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import type { Receta } from "@/lib/types";

export function DashboardView({
  fecha,
  christmasOpen,
}: {
  fecha: string;
  christmasOpen: boolean;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const [recipes, setRecipes] = useState<Receta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const recipeResult = await supabase.from("recetas").select("*").order("created_at", { ascending: false }).limit(3);
    if (recipeResult.error) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    setRecipes(parseRecetas(recipeResult.data));
    setError("");
    setLoading(false);
  }, [common]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    const onUpdate = () => void load();
    window.addEventListener(DATA_EVENT, onUpdate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, onUpdate);
    };
  }, [load]);

  const shortcuts = [
    { href: "/catalogo" as const, icon: BookOpen, title: t("ingredientBank") },
    { href: "/compra" as const, icon: ShoppingCart, title: t("shoppingLink") },
    { href: "/plan-diario" as const, icon: CalendarDays, title: t("planLink", { date: fecha }) },
    { href: "/comunidad" as const, icon: Users, title: t("communityLink") },
    { href: "/gym" as const, icon: Dumbbell, title: t("gymLink") },
    { href: "/programa" as const, icon: Sparkles, title: t("programLink") },
  ];

  return (
    <div className="min-w-0">
      <h1 className="break-words font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl sm:leading-none">
        {t("title")}
      </h1>
      <p className="mt-2 max-w-xl text-base text-muted">{t("subtitle")}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          className={`${cardClass} flex min-w-0 items-center gap-4 text-left transition active:scale-[0.98]`}
          onClick={openVideoModal}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lime text-lime-ink">
            <Video className="h-6 w-6" aria-hidden />
          </span>
          <span className="min-w-0 break-words font-display text-2xl font-bold leading-tight">{t("fromVideo")}</span>
        </button>
        <Link href="/recetas" className={`${cardClass} flex min-w-0 items-center gap-4 transition active:scale-[0.98]`}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-line bg-background text-ink">
            <PenLine className="h-6 w-6" aria-hidden />
          </span>
          <span className="min-w-0 break-words font-display text-2xl font-bold leading-tight">{t("byHand")}</span>
        </Link>
      </div>
      {christmasOpen ? (
        <Link href="/navidad" className={`${cardClass} mt-3 flex min-w-0 items-center gap-4 transition active:scale-[0.98]`}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lime text-lime-ink">
            <Gift className="h-6 w-6" aria-hidden />
          </span>
          <span className="min-w-0 break-words font-display text-2xl font-bold leading-tight">{t("christmasTitle")}</span>
        </Link>
      ) : null}
      {error ? <p className="mt-4 text-sm font-medium text-danger">{error}</p> : null}
      <section className="mt-8">
        <h2 className="mb-3 break-words font-display text-2xl font-bold">{t("recent")}</h2>
        {loading ? <CardGridSkeleton media label={common("loading")} /> : null}
        {!loading && recipes.length === 0 ? <p className={mutedText}>{t("noRecipes")}</p> : null}
        {!loading && recipes.length > 0 ? (
          <ul className="grid gap-3 sm:grid-cols-3">
            {recipes.map((recipe) => (
              <li key={recipe.id}>
                <Link
                  href="/recetas"
                  className={`${cardClass} flex h-full min-w-0 flex-col transition hover:bg-background`}
                >
                  <span className="mb-3 block aspect-[16/10] overflow-hidden rounded-2xl bg-background">
                    {recipe.imagen_url ? (
                      <img src={recipe.imagen_url} alt="" className="h-full w-full object-cover" />
                    ) : null}
                  </span>
                  <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1">
                      <span className={`${eyebrowClass} block truncate`}>
                        {meals(recipe.tipo_comida)}
                        {recipe.metodos_coccion.length > 0
                          ? ` · ${formatCookMethods(recipe.metodos_coccion, cookMethods)}`
                          : ""}
                      </span>
                      <span className="mt-2 block break-words font-display text-2xl font-bold leading-tight">
                        {recipe.nombre}
                      </span>
                    </span>
                    <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <ul className="mt-8 grid grid-cols-2 gap-3">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="min-w-0">
              <Link href={item.href} className={`${cardClass} flex h-full min-w-0 flex-col gap-3 transition active:scale-[0.98]`}>
                <Icon className="h-5 w-5 text-lime" aria-hidden />
                <span className="block min-w-0 break-words font-semibold">{item.title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
