"use client";

import { Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { GeneratePulse } from "@/components/GeneratePulse";
import {
  Field,
  FilterChip,
  Modal,
  SectionLabel,
  buttonPrimary,
  buttonSecondary,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { normalizeName } from "@/lib/ingest";
import { asNumber, asRecord, asString, parseCookMethods } from "@/lib/parse";
import type { BriefIngredient } from "@/lib/recipe-ai";
import { createClient } from "@/lib/supabase/client";
import { MEAL_TYPES, isLocale, type CookMethod, type Ingredient, type MealType, type Producto, type Receta } from "@/lib/types";

type Source = "routine" | "pantry" | "community" | "custom" | "suggested";

type Choice = {
  nombre: string;
  source: Source;
  producto_id: string | null;
  uses: number;
  kcal_100g: number | null;
  proteinas_100g: number | null;
  hidratos_100g: number | null;
  grasas_100g: number | null;
};

type CreatedRecipe = {
  nombre: string;
  tipo_comida: MealType;
  metodos_coccion: CookMethod[];
  tiempo_min: number;
  ingredientes: Ingredient[];
  preparacion: string[];
};

const PREVIEW = 16;

function choiceKey(nombre: string) {
  return normalizeName(nombre);
}

function brief(choice: Choice): BriefIngredient {
  return {
    nombre: choice.nombre,
    kcal_100g: choice.kcal_100g,
    proteinas_100g: choice.proteinas_100g,
    hidratos_100g: choice.hidratos_100g,
    grasas_100g: choice.grasas_100g,
  };
}

function withNutrition(recipe: CreatedRecipe, selected: Choice[], meal: MealType): CreatedRecipe {
  const known = new Map(selected.map((item) => [choiceKey(item.nombre), item]));
  const used = new Set<string>();
  const ingredientes = recipe.ingredientes.map((ingredient) => {
    const key = choiceKey(ingredient.nombre);
    used.add(key);
    const match = known.get(key);
    if (
      !match ||
      match.kcal_100g == null ||
      match.proteinas_100g == null ||
      match.hidratos_100g == null ||
      match.grasas_100g == null
    ) {
      return ingredient;
    }
    return {
      ...ingredient,
      nombre: match.nombre,
      producto_id: match.producto_id,
      kcal_100g: match.kcal_100g,
      proteinas_100g: match.proteinas_100g,
      hidratos_100g: match.hidratos_100g,
      grasas_100g: match.grasas_100g,
    };
  });
  for (const item of selected) {
    const key = choiceKey(item.nombre);
    if (used.has(key)) continue;
    if (
      item.kcal_100g == null ||
      item.proteinas_100g == null ||
      item.hidratos_100g == null ||
      item.grasas_100g == null
    ) {
      continue;
    }
    ingredientes.push({
      producto_id: item.producto_id,
      nombre: item.nombre,
      gramos_base: 80,
      kcal_100g: item.kcal_100g,
      proteinas_100g: item.proteinas_100g,
      hidratos_100g: item.hidratos_100g,
      grasas_100g: item.grasas_100g,
    });
  }
  return {
    ...recipe,
    tipo_comida: meal,
    tiempo_min: recipe.tiempo_min > 0 ? recipe.tiempo_min : 20,
    ingredientes,
  };
}

function readCreated(value: unknown): CreatedRecipe | null {
  const record = asRecord(value);
  const recipe = asRecord(record?.recipe);
  if (!recipe) return null;
  const nombre = asString(recipe.nombre);
  const tipo = asString(recipe.tipo_comida);
  if (!nombre || !MEAL_TYPES.some((meal) => meal === tipo)) return null;
  const raw = Array.isArray(recipe.ingredientes) ? recipe.ingredientes : [];
  const ingredientes = raw.flatMap((item) => {
    const ingredient = asRecord(item);
    const ingredientName = asString(ingredient?.nombre);
    const grams = asNumber(ingredient?.gramos_base, Number.NaN);
    if (!ingredient || !ingredientName || !Number.isFinite(grams) || grams <= 0) return [];
    const parsed: Ingredient = {
      producto_id: null,
      nombre: ingredientName,
      gramos_base: grams,
      kcal_100g: Math.max(0, asNumber(ingredient.kcal_100g)),
      proteinas_100g: Math.max(0, asNumber(ingredient.proteinas_100g)),
      hidratos_100g: Math.max(0, asNumber(ingredient.hidratos_100g)),
      grasas_100g: Math.max(0, asNumber(ingredient.grasas_100g)),
    };
    return [parsed];
  });
  if (ingredientes.length === 0) return null;
  const preparacion = Array.isArray(recipe.preparacion)
    ? recipe.preparacion.map((step) => asString(step)).filter(Boolean)
    : [];
  return {
    nombre,
    tipo_comida: tipo as MealType,
    metodos_coccion: parseCookMethods(recipe.metodos_coccion),
    tiempo_min: Math.max(0, Math.round(asNumber(recipe.tiempo_min))),
    ingredientes,
    preparacion,
  };
}

function readSuggestions(value: unknown): BriefIngredient[] {
  const record = asRecord(value);
  if (!Array.isArray(record?.ingredients)) return [];
  return record.ingredients.flatMap((item) => {
    const ingredient = asRecord(item);
    const nombre = asString(ingredient?.nombre);
    if (!ingredient || !nombre) return [];
    return [
      {
        nombre,
        kcal_100g: asNumber(ingredient.kcal_100g, Number.NaN),
        proteinas_100g: asNumber(ingredient.proteinas_100g, Number.NaN),
        hidratos_100g: asNumber(ingredient.hidratos_100g, Number.NaN),
        grasas_100g: asNumber(ingredient.grasas_100g, Number.NaN),
      },
    ].filter(
      (entry) =>
        Number.isFinite(entry.kcal_100g) &&
        Number.isFinite(entry.proteinas_100g) &&
        Number.isFinite(entry.hidratos_100g) &&
        Number.isFinite(entry.grasas_100g),
    );
  });
}

export function RecipeAiModal({
  products,
  recipes,
  onClose,
  onReady,
}: {
  products: Producto[];
  recipes: Receta[];
  onClose: () => void;
  onReady: (recipe: CreatedRecipe) => void;
}) {
  const t = useTranslations("recipes");
  const meals = useTranslations("meals");
  const localeValue = useLocale();
  const locale = isLocale(localeValue) ? localeValue : "es";
  const [step, setStep] = useState<"brief" | "ingredients">("brief");
  const [meal, setMeal] = useState<MealType>("comida");
  const [prompt, setPrompt] = useState("");
  const [query, setQuery] = useState("");
  const [custom, setCustom] = useState("");
  const [community, setCommunity] = useState<Choice[]>([]);
  const [selected, setSelected] = useState<Choice[]>([]);
  const [error, setError] = useState("");
  const [working, setWorking] = useState<"suggest" | "create" | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("ingredientes_globales")
      .select("nombre, kcal_100g, proteinas_100g, hidratos_100g, grasas_100g")
      .order("created_at", { ascending: false })
      .limit(240)
      .then(({ data }) => {
        if (!Array.isArray(data)) return;
        const seen = new Set<string>();
        const items: Choice[] = [];
        for (const row of data) {
          const record = asRecord(row);
          const nombre = asString(record?.nombre);
          const key = choiceKey(nombre);
          if (!record || !key || seen.has(key)) continue;
          seen.add(key);
          items.push({
            nombre,
            source: "community",
            producto_id: null,
            uses: 0,
            kcal_100g: Math.max(0, asNumber(record.kcal_100g)),
            proteinas_100g: Math.max(0, asNumber(record.proteinas_100g)),
            hidratos_100g: Math.max(0, asNumber(record.hidratos_100g)),
            grasas_100g: Math.max(0, asNumber(record.grasas_100g)),
          });
          if (items.length >= 40) break;
        }
        setCommunity(items);
      });
  }, []);

  const pools = useMemo(() => {
    const byKey = new Map<string, Choice>();
    for (const product of products) {
      const key = choiceKey(product.nombre);
      if (!key) continue;
      byKey.set(key, {
        nombre: product.nombre,
        source: "pantry",
        producto_id: product.id,
        uses: 0,
        kcal_100g: product.kcal_100g,
        proteinas_100g: product.proteinas_100g,
        hidratos_100g: product.hidratos_100g,
        grasas_100g: product.grasas_100g,
      });
    }
    for (const recipe of recipes) {
      const seen = new Set<string>();
      for (const ingredient of recipe.ingredientes) {
        const key = choiceKey(ingredient.nombre);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const current = byKey.get(key);
        if (current) {
          current.uses += 1;
          current.source = "routine";
          continue;
        }
        byKey.set(key, {
          nombre: ingredient.nombre,
          source: "routine",
          producto_id: ingredient.producto_id,
          uses: 1,
          kcal_100g: ingredient.kcal_100g,
          proteinas_100g: ingredient.proteinas_100g,
          hidratos_100g: ingredient.hidratos_100g,
          grasas_100g: ingredient.grasas_100g,
        });
      }
    }
    const routine = [...byKey.values()]
      .filter((item) => item.source === "routine")
      .sort((a, b) => b.uses - a.uses || a.nombre.localeCompare(b.nombre, locale));
    const pantry = [...byKey.values()]
      .filter((item) => item.source === "pantry")
      .sort((a, b) => a.nombre.localeCompare(b.nombre, locale));
    const owned = new Set([...routine, ...pantry].map((item) => choiceKey(item.nombre)));
    const shared = community.filter((item) => !owned.has(choiceKey(item.nombre)));
    return { routine, pantry, community: shared, lookup: byKey };
  }, [community, locale, products, recipes]);

  const selectedKeys = new Set(selected.map((item) => choiceKey(item.nombre)));
  const needle = query.trim().toLowerCase();

  function visible(items: Choice[]) {
    const filtered = needle ? items.filter((item) => item.nombre.toLowerCase().includes(needle)) : items;
    return {
      items: filtered.slice(0, needle ? 40 : PREVIEW),
      hidden: Math.max(0, filtered.length - (needle ? 40 : PREVIEW)),
    };
  }

  function toggle(choice: Choice) {
    const key = choiceKey(choice.nombre);
    const exists = selected.some((item) => choiceKey(item.nombre) === key);
    if (!exists && selected.length >= 16) {
      setError(t("aiLimit"));
      return;
    }
    setError("");
    setSelected((current) =>
      exists ? current.filter((item) => choiceKey(item.nombre) !== key) : [...current, choice],
    );
  }

  function addCustom() {
    const nombre = custom.trim().replace(/\s+/g, " ").slice(0, 80);
    const key = choiceKey(nombre);
    if (nombre.length < 2) return;
    const known =
      pools.lookup.get(key) ?? community.find((item) => choiceKey(item.nombre) === key) ?? null;
    toggle(
      known ?? {
        nombre,
        source: "custom",
        producto_id: null,
        uses: 0,
        kcal_100g: null,
        proteinas_100g: null,
        hidratos_100g: null,
        grasas_100g: null,
      },
    );
    setCustom("");
  }

  function fail(code: string, mode: "suggest" | "create") {
    if (code === "unauthorized") setError(t("aiUnauthorized"));
    else if (code === "config") setError(t("aiConfig"));
    else if (code === "model") setError(t("aiModel"));
    else if (code === "busy") setError(t("aiBusy"));
    else if (code === "empty") setError(mode === "suggest" ? t("aiEmptySuggest") : t("aiEmpty"));
    else setError(mode === "suggest" ? t("aiSuggestFailed") : t("aiFailed"));
  }

  async function post(mode: "suggest" | "create") {
    const response = await fetch("/api/suggest-recipe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale,
        mode,
        tipo_comida: meal,
        prompt: prompt.trim(),
        selected: selected.map(brief),
        context: [...pools.routine, ...pools.pantry, ...pools.community].slice(0, 60).map(brief),
      }),
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      fail(asString(asRecord(body)?.error) || "gemini", mode);
      return null;
    }
    return body;
  }

  async function recommend() {
    if (!prompt.trim() && selected.length === 0) {
      setError(t("aiNeedBrief"));
      return;
    }
    setWorking("suggest");
    setError("");
    const body = await post("suggest");
    setWorking(null);
    if (!body) return;
    const suggestions = readSuggestions(body);
    if (suggestions.length === 0) {
      setError(t("aiEmptySuggest"));
      return;
    }
    setSelected((current) => {
      const next = [...current];
      const keys = new Set(next.map((item) => choiceKey(item.nombre)));
      for (const suggestion of suggestions) {
        const key = choiceKey(suggestion.nombre);
        if (!key || keys.has(key) || next.length >= 16) continue;
        const known =
          pools.lookup.get(key) ?? community.find((item) => choiceKey(item.nombre) === key) ?? null;
        next.push(
          known ?? {
            nombre: suggestion.nombre,
            source: "suggested",
            producto_id: null,
            uses: 0,
            kcal_100g: suggestion.kcal_100g,
            proteinas_100g: suggestion.proteinas_100g,
            hidratos_100g: suggestion.hidratos_100g,
            grasas_100g: suggestion.grasas_100g,
          },
        );
        keys.add(key);
      }
      return next;
    });
  }

  async function create() {
    if (!prompt.trim() && selected.length === 0) {
      setError(t("aiNeedBrief"));
      return;
    }
    setWorking("create");
    setError("");
    const body = await post("create");
    setWorking(null);
    if (!body) return;
    const recipe = readCreated(body);
    if (!recipe) {
      setError(t("aiEmpty"));
      return;
    }
    onReady(withNutrition(recipe, selected, meal));
  }

  function chips(items: Choice[]) {
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        {items.map((item) => {
          const active = selectedKeys.has(choiceKey(item.nombre));
          return (
            <button
              key={`${item.source}-${choiceKey(item.nombre)}`}
              type="button"
              onClick={() => toggle(item)}
              className={`h-10 min-w-0 max-w-full truncate rounded-2xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
                active ? "bg-lime text-lime-ink" : "border border-line bg-surface text-ink"
              }`}
            >
              {item.nombre}
            </button>
          );
        })}
      </div>
    );
  }

  function group(title: string, empty: string, items: Choice[]) {
    const view = visible(items);
    return (
      <section>
        <SectionLabel>{title}</SectionLabel>
        {view.items.length === 0 ? <p className={`mt-2 ${mutedText}`}>{empty}</p> : chips(view.items)}
        {view.hidden > 0 ? <p className={`mt-2 ${mutedText}`}>{t("aiMore", { count: view.hidden })}</p> : null}
      </section>
    );
  }

  return (
    <Modal
      title={t("aiTitle")}
      onClose={onClose}
      footer={
        step === "brief" ? (
          <button type="button" className={`${buttonPrimary} w-full`} onClick={() => setStep("ingredients")}>
            {t("aiContinue")}
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={buttonSecondary} disabled={working !== null} onClick={() => setStep("brief")}>
              {t("aiBack")}
            </button>
            <button type="button" className={buttonPrimary} disabled={working !== null} onClick={() => void create()}>
              <Sparkles className="h-5 w-5" aria-hidden />
              {t("aiGenerate")}
            </button>
          </div>
        )
      }
    >
      {working ? (
        <GeneratePulse label={working === "create" ? t("aiGenerating") : t("aiRecommending")} />
      ) : step === "brief" ? (
        <div className="grid gap-5">
          <p className={mutedText}>{t("aiIntro")}</p>
          <p className={mutedText}>{t("aiProfileHint")}</p>
          <section>
            <SectionLabel>{t("aiQuestionMeal")}</SectionLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {MEAL_TYPES.map((item) => (
                <FilterChip key={item} active={meal === item} label={meals(item)} onClick={() => setMeal(item)} />
              ))}
            </div>
          </section>
          <Field label={t("aiQuestionIdea")}>
            <textarea
              className="h-28 w-full resize-none rounded-2xl border border-line bg-background px-3 py-3 text-base text-ink outline-none transition focus:border-lime focus:ring-2 focus:ring-lime/40"
              value={prompt}
              maxLength={400}
              placeholder={t("aiPromptPlaceholder")}
              onChange={(event) => setPrompt(event.target.value)}
            />
          </Field>
        </div>
      ) : (
        <div className="grid gap-5">
          <p className={mutedText}>{t("aiIngredientsHint", { meal: meals(meal) })}</p>
          {selected.length > 0 ? (
            <section>
              <SectionLabel>{t("aiSelected", { count: selected.length })}</SectionLabel>
              {chips(selected)}
            </section>
          ) : (
            <p className={mutedText}>{t("aiNoneSelected")}</p>
          )}
          <button
            type="button"
            className={buttonSecondary}
            disabled={working !== null}
            onClick={() => void recommend()}
          >
            <Sparkles className="h-5 w-5" aria-hidden />
            {t("aiRecommend")}
          </button>
          <div className="flex gap-2">
            <input
              className={inputClass}
              value={custom}
              maxLength={80}
              placeholder={t("aiAddPlaceholder")}
              onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addCustom();
                }
              }}
            />
            <button type="button" className={buttonSecondary} onClick={addCustom}>
              {t("aiAdd")}
            </button>
          </div>
          <Field label={t("aiSearch")}>
            <input className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} />
          </Field>
          {group(t("aiRoutine"), needle ? t("aiNoMatch") : t("aiRoutineEmpty"), pools.routine)}
          {group(t("aiPantry"), needle ? t("aiNoMatch") : t("aiPantryEmpty"), pools.pantry)}
          {group(t("aiCommunity"), needle ? t("aiNoMatch") : t("aiCommunityEmpty"), pools.community)}
        </div>
      )}
      {error ? <p className={`mt-4 ${errorText}`}>{error}</p> : null}
    </Modal>
  );
}
