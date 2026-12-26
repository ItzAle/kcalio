"use client";

import { BookOpen, CalendarDays, Dumbbell, Gift, PenLine, ShoppingCart, Sparkles, Users, Video } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { cardClass, eyebrowClass, formatCookMethods, mutedText } from "@/components/ui";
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
  const [ingredientCount, setIngredientCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [recipeResult, ingredientResult] = await Promise.all([
      supabase.from("recetas").select("*").order("created_at", { ascending: false }).limit(3),
      supabase.from("productos").select("id", { count: "exact", head: true }),
    ]);
    if (recipeResult.error || ingredientResult.error) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    setRecipes(parseRecetas(recipeResult.data));
    setIngredientCount(ingredientResult.count ?? 0);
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

  const steps = [t("stepRecipe"), t("stepIngredients"), t("stepShopping")];
  const shortcuts = [
    { href: "/catalogo" as const, icon: BookOpen, title: t("ingredientBank", { count: ingredientCount }), hint: t("ingredientHint") },
    { href: "/compra" as const, icon: ShoppingCart, title: t("shoppingLink"), hint: "" },
    { href: "/plan-diario" as const, icon: CalendarDays, title: t("planLink", { date: fecha }), hint: "" },
    { href: "/comunidad" as const, icon: Users, title: t("communityLink"), hint: "" },
    { href: "/gym" as const, icon: Dumbbell, title: t("gymLink"), hint: t("gymHint") },
    { href: "/programa" as const, icon: Sparkles, title: t("programLink"), hint: t("programHint") },
  ];

  return (
    <div className="min-w-0">
      <p className={eyebrowClass}>{common("today")}</p>
      <h1 className="mt-2 break-words font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl sm:leading-none">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-xl text-base text-muted">{t("subtitle")}</p>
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
          <span className="min-w-0">
            <span className="block break-words font-display text-2xl font-bold leading-tight">{t("christmasTitle")}</span>
            <span className="mt-1 block text-sm text-muted">{t("christmasHint")}</span>
          </span>
        </Link>
      ) : null}
      <ol className="-mx-3 mt-6 flex snap-x gap-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
        {steps.map((step, index) => (
          <li key={step} className={`${cardClass} min-w-[78%] snap-start sm:min-w-0`}>
            <span className="font-display text-5xl font-bold leading-none text-lime">
              {String(index + 1).padStart(2, "0")}
            </span>
            <p className="mt-3 text-base">{step}</p>
          </li>
        ))}
      </ol>
      {error ? <p className="mt-4 text-sm font-medium text-danger">{error}</p> : null}
      <section className="mt-8">
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="min-w-0 break-words font-display text-2xl font-bold">{t("recent")}</h2>
          <Link href="/recetas" className="shrink-0 text-sm font-semibold text-kcal">
            {t("seeRecipes")}
          </Link>
        </div>
        {loading ? <p className={mutedText}>{common("loading")}</p> : null}
        {!loading && recipes.length === 0 ? <p className={mutedText}>{t("noRecipes")}</p> : null}
        <ul className="grid gap-3 sm:grid-cols-3">
          {recipes.map((recipe) => (
            <li key={recipe.id} className={cardClass}>
              {recipe.imagen_url ? (
                <img
                  src={recipe.imagen_url}
                  alt={recipe.nombre}
                  className="mb-3 aspect-[16/10] w-full rounded-2xl object-cover"
                />
              ) : null}
              <p className={eyebrowClass}>
                {meals(recipe.tipo_comida)}
                {recipe.metodos_coccion.length > 0
                  ? ` · ${formatCookMethods(recipe.metodos_coccion, cookMethods)}`
                  : ""}
              </p>
              <p className="mt-2 break-words font-display text-2xl font-bold leading-tight">{recipe.nombre}</p>
            </li>
          ))}
        </ul>
      </section>
      <ul className="mt-8 grid grid-cols-2 gap-3">
        {shortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href} className="min-w-0">
              <Link href={item.href} className={`${cardClass} flex h-full min-w-0 flex-col gap-3 transition active:scale-[0.98]`}>
                <Icon className="h-5 w-5 text-lime" aria-hidden />
                <span className="min-w-0">
                  <span className="block break-words font-semibold">{item.title}</span>
                  {item.hint ? <span className="mt-1 block text-sm text-muted">{item.hint}</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
