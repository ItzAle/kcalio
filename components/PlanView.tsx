"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  EmptyState,
  MacroLine,
  PageHeader,
  SectionLabel,
  Status,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  eyebrowClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { DATA_EVENT } from "@/lib/events";
import { formatNumber } from "@/lib/format";
import { parsePlan } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_DISTRIBUTION,
  MEAL_TYPES,
  type MealType,
  type MenuOption,
  type MenuResponse,
} from "@/lib/types";

export function PlanView({ fecha }: { fecha: string }) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const locale = useLocale();
  const [inputs, setInputs] = useState<Record<MealType, string>>({
    desayuno: String(DEFAULT_DISTRIBUTION.desayuno),
    almuerzo: String(DEFAULT_DISTRIBUTION.almuerzo),
    comida: String(DEFAULT_DISTRIBUTION.comida),
    cena: String(DEFAULT_DISTRIBUTION.cena),
  });
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [selected, setSelected] = useState<Partial<Record<MealType, string>>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadToday = useCallback(async () => {
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("planes_diarios")
      .select("*")
      .eq("fecha", fecha)
      .maybeSingle();
    if (loadError || !data) return;
    const plan = parsePlan(data);
    if (!plan) return;
    setInputs({
      desayuno: String(plan.distribucion_kcal.desayuno),
      almuerzo: String(plan.distribucion_kcal.almuerzo),
      comida: String(plan.distribucion_kcal.comida),
      cena: String(plan.distribucion_kcal.cena),
    });
  }, [fecha]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadToday();
    }, 0);
    window.addEventListener(DATA_EVENT, loadToday);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, loadToday);
    };
  }, [loadToday]);

  const total = MEAL_TYPES.reduce((sum, meal) => sum + (Number(inputs[meal].replace(",", ".")) || 0), 0);

  function distributionOrNull() {
    const distribution = {} as Record<MealType, number>;
    for (const meal of MEAL_TYPES) {
      const value = Number(inputs[meal].replace(",", "."));
      if (!Number.isFinite(value) || value <= 0) return null;
      distribution[meal] = Math.round(value);
    }
    return distribution;
  }

  async function generate() {
    const distribution = distributionOrNull();
    if (!distribution) {
      setError(t("invalidDistribution"));
      return;
    }
    setLoading(true);
    setError("");
    setStatus("");
    const response = await fetch("/api/generate-menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ distribucion: distribution }),
    });
    const body = (await response.json()) as MenuResponse & { error?: string };
    setLoading(false);
    if (!response.ok || body.error) {
      setError(body.error === "unauthorized" ? common("error") : common("error"));
      return;
    }
    setMenu(body);
    setSelected({});
  }

  async function save() {
    if (!menu) return;
    const mealsWithOptions = MEAL_TYPES.filter((meal) => menu.comidas[meal].length > 0);
    if (mealsWithOptions.some((meal) => !selected[meal])) {
      setError(t("needSelection"));
      return;
    }
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const comidas: Record<string, { nombre: string; kcal: number; proteinas: number; hidratos: number; grasas: number }> = {};
    for (const meal of MEAL_TYPES) {
      const option = menu.comidas[meal].find((item) => item.id === selected[meal]);
      if (!option) continue;
      comidas[meal] = {
        nombre: option.nombre,
        kcal: option.totales.kcal,
        proteinas: option.totales.proteinas,
        hidratos: option.totales.hidratos,
        grasas: option.totales.grasas,
      };
    }
    const { error: saveError } = await supabase.from("planes_diarios").upsert(
      {
        user_id: data.user.id,
        fecha,
        objetivo_kcal: menu.total,
        distribucion_kcal: menu.distribucion,
        comidas_seleccionadas: comidas,
      },
      { onConflict: "user_id,fecha" },
    );
    if (saveError) {
      setError(common("error"));
      return;
    }
    setError("");
    setStatus(t("saved"));
  }

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <p className={`mb-4 ${mutedText}`}>{t("defaultHint")}</p>
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <section className={`${cardClass} mb-6`}>
        <h2 className="mb-3 font-display text-2xl font-bold">{t("distribution")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MEAL_TYPES.map((meal) => (
            <label key={meal} className="text-sm">
              <span className="mb-1 block font-medium">{meals(meal)}</span>
              <input
                className={inputClass}
                inputMode="numeric"
                value={inputs[meal]}
                onChange={(event) => {
                  setInputs({ ...inputs, [meal]: event.target.value });
                  setMenu(null);
                }}
              />
            </label>
          ))}
        </div>
        <p className="mt-5">
          <span className="font-display text-6xl font-bold leading-none text-kcal">{formatNumber(total, locale)}</span>
          <span className="mt-1 block text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {t("total")} · {common("kcal")}
          </span>
        </p>
        <button type="button" className={`${buttonPrimary} mt-4`} disabled={loading} onClick={generate}>
          {loading ? t("generating") : t("generate")}
        </button>
      </section>
      {menu
        ? MEAL_TYPES.map((meal) => (
            <section key={meal} className="mb-6">
              <h2 className="mb-3 font-display text-3xl font-bold leading-none">
                {meals(meal)}
                <span className="mt-1 block text-base font-semibold tracking-normal text-kcal">
                  {formatNumber(menu.distribucion[meal], locale)} {common("kcal")}
                </span>
              </h2>
              {menu.comidas[meal].length === 0 ? (
                <EmptyState>{t("emptyMeal")}</EmptyState>
              ) : (
                <div className="grid gap-3 lg:grid-cols-3">
                  {menu.comidas[meal].map((option, index) => (
                    <OptionCard
                      key={option.id}
                      option={option}
                      index={index}
                      active={selected[meal] === option.id}
                      onSelect={() => setSelected({ ...selected, [meal]: option.id })}
                    />
                  ))}
                </div>
              )}
            </section>
          ))
        : null}
      {menu ? (
        <button type="button" className={buttonPrimary} onClick={save}>
          {t("saveDay")}
        </button>
      ) : null}
    </div>
  );
}

function OptionCard({
  option,
  index,
  active,
  onSelect,
}: {
  option: MenuOption;
  index: number;
  active: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const locale = useLocale();
  return (
    <article className={`${cardClass} ${active ? "border-lime" : ""}`}>
      <p className={eyebrowClass}>
        {t("option", { number: index + 1 })} · {option.source === "receta" ? t("sourceRecipe") : t("sourceProduct")}
      </p>
      <h3 className="mt-2 font-display text-3xl font-bold leading-none">{option.nombre}</h3>
      {option.tiempo_min !== null ? (
        <p className={`mt-2 ${mutedText}`}>
          {option.tiempo_min} {common("minutes")}
        </p>
      ) : null}
      <div className="mt-3">
        <MacroLine
          kcal={Math.round(option.totales.kcal)}
          proteinas={option.totales.proteinas}
          hidratos={option.totales.hidratos}
          grasas={option.totales.grasas}
        />
      </div>
      <p className="mt-3">
        <SectionLabel>{t("gramsAdjusted")}</SectionLabel>
      </p>
      <ul className="mt-1 space-y-1 text-sm">
        {option.ingredientes.map((ingredient) => (
          <li key={`${option.id}-${ingredient.nombre}`}>
            {ingredient.nombre}: {formatNumber(ingredient.gramos, locale, 1)} {common("grams")}
          </li>
        ))}
      </ul>
      <button type="button" className={`${active ? buttonPrimary : buttonSecondary} mt-4`} onClick={onSelect}>
        {active ? t("selected") : t("select")}
      </button>
    </article>
  );
}
