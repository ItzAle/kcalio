"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { GeneratePulse } from "@/components/GeneratePulse";
import { encodePlanDrag, PlanWeekCalendar } from "@/components/PlanWeekCalendar";
import {
  EmptyState,
  Field,
  FilterChip,
  ListSkeleton,
  MacroLine,
  PageHeader,
  SectionLabel,
  Status,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  eyebrowClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { jobErrorCode, postJob } from "@/lib/poll-job";
import { formatNumber } from "@/lib/format";
import { addMissingToShopping, type StockItem } from "@/lib/pantry";
import { parsePlanes } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import {
  MEAL_COUNTS,
  PLAN_NAME_MAX,
  distributionForCount,
  isMealCount,
  mealCountFromDistribution,
  mealsForCount,
  mealsFromDistribution,
  type ComidaGuardada,
  type ComidasSeleccionadas,
  type MealCount,
  type MealType,
  type MenuOption,
  type MenuResponse,
  type PlanDiario,
} from "@/lib/types";

type EditorMode = { kind: "new" } | { kind: "edit"; plan: PlanDiario };

function inputsFromDistribution(
  meals: MealType[],
  distribution: Partial<Record<MealType, number>>,
) {
  const inputs: Partial<Record<MealType, string>> = {};
  for (const meal of meals) {
    inputs[meal] = String(distribution[meal] ?? "");
  }
  return inputs;
}

function schemaMessage(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("nombre") ||
    lower.includes("merienda") ||
    lower.includes("column") ||
    lower.includes("schema") ||
    lower.includes("tipo_comida") ||
    lower.includes("planes_semana")
  );
}

function stockFromMeals(comidas: ComidasSeleccionadas): StockItem[] {
  const items: StockItem[] = [];
  for (const comida of Object.values(comidas)) {
    if (!comida) continue;
    for (const ingredient of comida.ingredientes) {
      if (!ingredient.nombre.trim()) continue;
      items.push({
        nombre: ingredient.nombre.trim(),
        categoria: "otros",
        kcal_100g: ingredient.kcal_100g,
        proteinas_100g: ingredient.proteinas_100g,
        hidratos_100g: ingredient.hidratos_100g,
        grasas_100g: ingredient.grasas_100g,
        cantidad: ingredient.gramos > 0 ? ingredient.gramos : ingredient.gramos_base,
        unidad: "g",
      });
    }
  }
  return items;
}

function comidaFromOption(option: MenuOption): ComidaGuardada {
  return {
    nombre: option.nombre,
    kcal: option.totales.kcal,
    proteinas: option.totales.proteinas,
    hidratos: option.totales.hidratos,
    grasas: option.totales.grasas,
    receta_id: option.id.startsWith("recipe:") ? option.id.slice("recipe:".length) : null,
    tiempo_min: option.tiempo_min,
    ingredientes: option.ingredientes,
  };
}

export function PlanView({ fecha }: { fecha: string }) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const mealsT = useTranslations("meals");
  const locale = useLocale();
  const [plans, setPlans] = useState<PlanDiario[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [nombre, setNombre] = useState("");
  const [mealCount, setMealCount] = useState<MealCount>(4);
  const [inputs, setInputs] = useState<Partial<Record<MealType, string>>>(
    inputsFromDistribution(mealsForCount(4), distributionForCount(4)),
  );
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [selected, setSelected] = useState<Partial<Record<MealType, string>>>({});
  const [savedMeals, setSavedMeals] = useState<ComidasSeleccionadas>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [weekError, setWeekError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeMeals = mealsForCount(mealCount);

  const loadPlans = useCallback(async () => {
    setLoadingPlans(true);
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("planes_diarios")
      .select("*")
      .order("created_at", { ascending: false });
    if (loadError) {
      setError(schemaMessage(loadError.message) ? t("schema") : common("error"));
      setPlans([]);
      setLoadingPlans(false);
      return;
    }
    setPlans(parsePlanes(data));
    setError("");
    setLoadingPlans(false);
  }, [common, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadPlans();
    }, 0);
    window.addEventListener(DATA_EVENT, loadPlans);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, loadPlans);
    };
  }, [loadPlans]);

  const total = activeMeals.reduce(
    (sum, meal) => sum + (Number((inputs[meal] ?? "").replace(",", ".")) || 0),
    0,
  );

  function distributionOrNull() {
    const distribution: Partial<Record<MealType, number>> = {};
    for (const meal of activeMeals) {
      const value = Number((inputs[meal] ?? "").replace(",", "."));
      if (!Number.isFinite(value) || value <= 0) return null;
      distribution[meal] = Math.round(value);
    }
    return distribution;
  }

  function startNew() {
    setEditor({ kind: "new" });
    setNombre(t("defaultName", { date: fecha }));
    setMealCount(4);
    setInputs(inputsFromDistribution(mealsForCount(4), distributionForCount(4)));
    setMenu(null);
    setSelected({});
    setSavedMeals({});
    setStatus("");
    setError("");
  }

  function openPlan(plan: PlanDiario) {
    const count = mealCountFromDistribution(plan.distribucion_kcal);
    const meals = mealsFromDistribution(plan.distribucion_kcal);
    setEditor({ kind: "edit", plan });
    setNombre(plan.nombre);
    setMealCount(count);
    setInputs(inputsFromDistribution(meals, plan.distribucion_kcal));
    setMenu(null);
    setSelected({});
    setSavedMeals(plan.comidas_seleccionadas);
    setStatus("");
    setError("");
  }

  function changeMealCount(count: MealCount) {
    const distribution = distributionForCount(count);
    setMealCount(count);
    setInputs(inputsFromDistribution(mealsForCount(count), distribution));
    setMenu(null);
    setSelected({});
    setSavedMeals({});
  }

  function generateError(code: string | undefined) {
    if (code === "schema") return t("schema");
    if (code === "busy") return t("busy");
    if (code === "config") return t("config");
    if (code === "model") return t("model");
    if (code === "unauthorized") return common("error");
    return t("generateFailed");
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
    try {
      const body = (await postJob(
        "/api/generate-menu",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ distribucion: distribution, locale }),
          signal: AbortSignal.timeout(180_000),
        },
        180_000,
      )) as MenuResponse & { error?: string };
      if (body.error) {
        setError(generateError(body.error));
        return;
      }
      setMenu(body);
      setSelected({});
      setSavedMeals({});
      notifyDataChanged();
    } catch (error) {
      const code = jobErrorCode(error);
      setError(code === "network" ? t("network") : generateError(code));
    } finally {
      setLoading(false);
    }
  }

  function selectedComidas(): ComidasSeleccionadas | null {
    if (menu) {
      const comidas: ComidasSeleccionadas = {};
      for (const meal of activeMeals) {
        const options = menu.comidas[meal] ?? [];
        if (options.length === 0) return null;
        const option = options.find((item) => item.id === selected[meal]);
        if (!option) return null;
        comidas[meal] = comidaFromOption(option);
      }
      return comidas;
    }
    for (const meal of activeMeals) {
      if (!savedMeals[meal]) return null;
    }
    return savedMeals;
  }

  async function save() {
    const name = nombre.trim().slice(0, PLAN_NAME_MAX);
    if (!name) {
      setError(t("needName"));
      return;
    }
    const distribution = distributionOrNull();
    if (!distribution) {
      setError(t("invalidDistribution"));
      return;
    }
    const comidas = selectedComidas();
    if (!comidas) {
      setError(t("needSelection"));
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setSaving(false);
      return;
    }
    const payload = {
      user_id: data.user.id,
      nombre: name,
      fecha: editor?.kind === "edit" ? editor.plan.fecha : null,
      objetivo_kcal: activeMeals.reduce((sum, meal) => sum + (distribution[meal] ?? 0), 0),
      distribucion_kcal: distribution,
      comidas_seleccionadas: comidas,
    };
    const result =
      editor?.kind === "edit"
        ? await supabase
            .from("planes_diarios")
            .update(payload)
            .eq("id", editor.plan.id)
            .eq("user_id", data.user.id)
            .select("*")
            .single()
        : await supabase.from("planes_diarios").insert(payload).select("*").single();
    setSaving(false);
    if (result.error) {
      setError(schemaMessage(result.error.message) ? t("schema") : common("error"));
      return;
    }
    const saved = parsePlanes(result.data ? [result.data] : [])[0];
    setError("");
    setStatus(editor?.kind === "edit" ? t("updated") : t("saved"));
    setSavedMeals(comidas);
    setMenu(null);
    setSelected({});
    if (saved) setEditor({ kind: "edit", plan: saved });
    notifyDataChanged();
  }

  async function removePlan(plan: PlanDiario) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase
      .from("planes_diarios")
      .delete()
      .eq("id", plan.id)
      .eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    if (editor?.kind === "edit" && editor.plan.id === plan.id) {
      setEditor(null);
    }
    setStatus("");
    notifyDataChanged();
  }

  async function addPlanToShopping() {
    if (saving) return;
    const comidas = selectedComidas() ?? savedMeals;
    const items = stockFromMeals(comidas);
    if (items.length === 0) {
      setError(t("needSelection"));
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setSaving(false);
      return;
    }
    const result = await addMissingToShopping(supabase, data.user.id, items);
    setSaving(false);
    if (result.error) {
      setError(common("error"));
      return;
    }
    setError("");
    setStatus(result.added > 0 ? t("addedToShopping") : t("alreadyInShopping"));
    notifyDataChanged();
  }

  if (!editor) {
    return (
      <div>
        <PageHeader
          title={t("title")}
          action={
            <button type="button" className={`${buttonPrimary} w-full sm:w-auto`} onClick={startNew}>
              {t("newPlan")}
            </button>
          }
        />
        <Status>{status}</Status>
        {error || weekError ? <p className={`mb-4 ${errorText}`}>{error || weekError}</p> : null}
        <p className="mb-4">
          <Link href="/programa" className="text-sm font-semibold text-kcal">
            {t("programLink")}
          </Link>
        </p>
        <PlanWeekCalendar
          today={fecha}
          plans={plans}
          onOpenPlan={openPlan}
          onError={setWeekError}
          onStatus={setStatus}
        />
        {loadingPlans ? <ListSkeleton label={common("loading")} /> : null}
        {!loadingPlans && plans.length === 0 ? <EmptyState>{t("emptyPlans")}</EmptyState> : null}
        {!loadingPlans && plans.length > 0 ? (
          <p className={`mb-3 ${mutedText}`}>{t("savedPlansHint")}</p>
        ) : null}
        <div className="grid gap-3">
          {plans.map((plan) => {
            const meals = mealsFromDistribution(plan.distribucion_kcal);
            return (
              <article
                key={plan.id}
                className={`${cardClass} cursor-pointer transition hover:bg-background active:cursor-grabbing`}
                draggable
                onClick={() => openPlan(plan)}
                onDragStart={(event) => {
                  const payload = encodePlanDrag(plan.id, null);
                  event.dataTransfer.setData("application/x-kcalio-plan", payload);
                  event.dataTransfer.setData("text/plain", payload);
                  event.dataTransfer.effectAllowed = "copyMove";
                }}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className={eyebrowClass}>
                      {plan.created_at.slice(0, 10)} · {t("mealsLine", { count: meals.length })}
                    </p>
                    <h2 className="mt-2 break-words font-display text-3xl font-bold leading-tight">{plan.nombre}</h2>
                    <p className={`mt-2 ${mutedText}`}>{t("kcalLine", { kcal: formatNumber(plan.objetivo_kcal, locale) })}</p>
                  </div>
                  <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted" aria-hidden />
                </div>
                <ul className="mt-3 space-y-1 text-sm">
                  {meals.map((meal) => {
                    const comida = plan.comidas_seleccionadas[meal];
                    return (
                      <li key={meal}>
                        {mealsT(meal)}
                        {comida ? `: ${comida.nombre}` : ""}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4">
                  <button
                    type="button"
                    draggable={false}
                    className={`${buttonDanger} w-full sm:w-auto`}
                    onClick={(event) => {
                      event.stopPropagation();
                      void removePlan(plan);
                    }}
                  >
                    {t("deletePlan")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  const showingSaved = !menu && activeMeals.some((meal) => savedMeals[meal]);

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <button
        type="button"
        className={`${buttonSecondary} mb-4 w-full sm:w-auto`}
        onClick={() => {
          setEditor(null);
          setStatus("");
          setError("");
          setWeekError("");
        }}
      >
        {t("backToList")}
      </button>
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <section className={`${cardClass} mb-6`}>
        <Field label={t("planName")}>
          <input
            className={inputClass}
            value={nombre}
            maxLength={PLAN_NAME_MAX}
            placeholder={t("planNamePlaceholder")}
            onChange={(event) => setNombre(event.target.value)}
          />
        </Field>
        <p className="mt-4 text-sm font-semibold">{t("mealCount")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {MEAL_COUNTS.map((count) => (
            <FilterChip
              key={count}
              active={mealCount === count}
              label={t(count === 3 ? "meals3" : count === 5 ? "meals5" : "meals4")}
              onClick={() => {
                if (isMealCount(count)) changeMealCount(count);
              }}
            />
          ))}
        </div>
        <h2 className="mb-3 mt-5 font-display text-2xl font-bold">{t("distribution")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {activeMeals.map((meal) => (
            <label key={meal} className="text-sm">
              <span className="mb-1 block font-medium">{mealsT(meal)}</span>
              <input
                className={inputClass}
                inputMode="numeric"
                value={inputs[meal] ?? ""}
                onChange={(event) => {
                  setInputs({ ...inputs, [meal]: event.target.value });
                  setMenu(null);
                }}
              />
            </label>
          ))}
        </div>
        <p className="mt-5">
          <span className="font-display text-5xl font-bold leading-none text-kcal sm:text-6xl">
            {formatNumber(total, locale)}
          </span>
          <span className="mt-1 block text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            {t("total")} · {common("kcal")}
          </span>
        </p>
        <button
          type="button"
          className={`${buttonPrimary} mt-4 w-full sm:w-auto`}
          disabled={loading}
          onClick={() => void generate()}
        >
          {menu || showingSaved ? t("regenerate") : t("generate")}
        </button>
      </section>
      {loading ? (
        <div className="mb-6">
          <GeneratePulse label={t("generating")} />
        </div>
      ) : null}
      {!loading && showingSaved
        ? activeMeals.map((meal) => {
            const comida = savedMeals[meal];
            if (!comida) return null;
            return (
              <section key={meal} className="mb-6">
                <h2 className="mb-3 break-words font-display text-3xl font-bold leading-tight">
                  {mealsT(meal)}
                  <span className="mt-1 block text-base font-semibold tracking-normal text-kcal">
                    {formatNumber(Number(inputs[meal] ?? 0), locale)} {common("kcal")}
                  </span>
                </h2>
                <SavedMealCard comida={comida} />
              </section>
            );
          })
        : null}
      {!loading && menu
        ? activeMeals.map((meal) => (
            <section key={meal} className="mb-6">
              <h2 className="mb-3 break-words font-display text-3xl font-bold leading-tight">
                {mealsT(meal)}
                <span className="mt-1 block text-base font-semibold tracking-normal text-kcal">
                  {formatNumber(menu.distribucion[meal] ?? 0, locale)} {common("kcal")}
                </span>
              </h2>
              {(menu.comidas[meal] ?? []).length === 0 ? (
                <EmptyState>{t("emptyMeal")}</EmptyState>
              ) : (
                <div className="grid gap-3 lg:grid-cols-3">
                  {(menu.comidas[meal] ?? []).map((option, index) => (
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
      {!loading && (menu || showingSaved) ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            className={`${buttonPrimary} w-full sm:w-auto`}
            disabled={saving}
            onClick={() => void save()}
          >
            {t("savePlan")}
          </button>
          <button
            type="button"
            className={`${buttonSecondary} w-full sm:w-auto`}
            disabled={saving}
            onClick={() => void addPlanToShopping()}
          >
            {t("addToShopping")}
          </button>
          {editor.kind === "edit" ? (
            <button
              type="button"
              className={`${buttonDanger} w-full sm:w-auto`}
              onClick={() => void removePlan(editor.plan)}
            >
              {t("deletePlan")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SavedMealCard({ comida }: { comida: ComidaGuardada }) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const locale = useLocale();
  return (
    <article className={`${cardClass} border-lime`}>
      <p className={eyebrowClass}>{t("savedMeals")}</p>
      <h3 className="mt-2 break-words font-display text-3xl font-bold leading-tight">{comida.nombre}</h3>
      {comida.tiempo_min !== null ? (
        <p className={`mt-2 ${mutedText}`}>
          {comida.tiempo_min} {common("minutes")}
        </p>
      ) : null}
      <div className="mt-3">
        <MacroLine
          kcal={Math.round(comida.kcal)}
          proteinas={comida.proteinas}
          hidratos={comida.hidratos}
          grasas={comida.grasas}
        />
      </div>
      {comida.ingredientes.length > 0 ? (
        <>
          <p className="mt-3">
            <SectionLabel>{t("gramsAdjusted")}</SectionLabel>
          </p>
          <ul className="mt-1 space-y-1 text-sm">
            {comida.ingredientes.map((ingredient) => (
              <li key={`${comida.nombre}-${ingredient.nombre}`}>
                {ingredient.nombre}: {formatNumber(ingredient.gramos, locale, 1)} {common("grams")}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </article>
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
        {t("option", { number: index + 1 })} · {t("sourceRecipe")}
      </p>
      <h3 className="mt-2 break-words font-display text-3xl font-bold leading-tight">{option.nombre}</h3>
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
      <button
        type="button"
        className={`${active ? buttonPrimary : buttonSecondary} mt-4 w-full sm:w-auto`}
        onClick={onSelect}
      >
        {active ? t("selected") : t("select")}
      </button>
    </article>
  );
}
