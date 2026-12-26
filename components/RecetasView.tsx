"use client";

import { ImagePlus, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  EmptyState,
  Field,
  FilterChip,
  IngredientSheet,
  MacroLine,
  MealSelect,
  Modal,
  QuickCard,
  SectionLabel,
  StepSheet,
  PageHeader,
  Status,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  errorText,
  eyebrowClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { RecipeAiModal } from "@/components/RecipeAiModal";
import { shareRecipe } from "@/lib/community";
import { DATA_EVENT, notifyDataChanged, openVideoModal } from "@/lib/events";
import { deleteRecipeImage, isRecipeImage, RECIPE_IMAGE_ACCEPT, uploadRecipeImage } from "@/lib/images";
import { normalizeName } from "@/lib/ingest";
import { addMissingToShopping, rememberIngredients, stockFromIngredients } from "@/lib/pantry";
import { recipeTotals } from "@/lib/nutrition";
import { asRecord, asString, parseProductos, parseRecetas } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import {
  isLocale,
  MEAL_TYPES,
  type Ingredient,
  type MealType,
  type Producto,
  type Receta,
} from "@/lib/types";

type IngredientDraft = {
  producto_id: string;
  nombre: string;
  gramos_base: string;
  kcal_100g: string;
  proteinas_100g: string;
  hidratos_100g: string;
  grasas_100g: string;
};

type Draft = {
  nombre: string;
  tipo_comida: MealType;
  tiempo_min: string;
  ingredientes: IngredientDraft[];
  preparacion: string[];
  imagen_url: string | null;
  imagen_file: File | null;
};

function blankIngredient(): IngredientDraft {
  return {
    producto_id: "",
    nombre: "",
    gramos_base: "100",
    kcal_100g: "0",
    proteinas_100g: "0",
    hidratos_100g: "0",
    grasas_100g: "0",
  };
}

function emptyDraft(): Draft {
  return {
    nombre: "",
    tipo_comida: "comida",
    tiempo_min: "20",
    ingredientes: [blankIngredient()],
    preparacion: [""],
    imagen_url: null,
    imagen_file: null,
  };
}

function RecipePhoto({ src, alt }: { src: string | null; alt: string }) {
  if (!src) return null;
  return <img src={src} alt={alt} className="aspect-[16/10] w-full rounded-2xl object-cover" />;
}

function RecipeHero({
  src,
  alt,
  addLabel,
  changeLabel,
  removeLabel,
  onFile,
  onRemove,
}: {
  src: string | null;
  alt: string;
  addLabel: string;
  changeLabel: string;
  removeLabel: string;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  if (!src) {
    return (
      <label className="flex aspect-[2/1] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-lime/60 bg-lime/10 text-center">
        <ImagePlus className="h-8 w-8 text-lime" aria-hidden />
        <span className="font-semibold">{addLabel}</span>
        <input
          type="file"
          accept={RECIPE_IMAGE_ACCEPT}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null;
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
    );
  }
  return (
    <div className="relative">
      <img src={src} alt={alt} className="aspect-[4/3] w-full rounded-2xl object-cover" />
      <div className="absolute inset-x-3 bottom-3 flex gap-2">
        <PhotoPicker label={changeLabel} onFile={onFile} />
        <button type="button" className={`${buttonDanger} bg-surface/90`} onClick={onRemove}>
          {removeLabel}
        </button>
      </div>
    </div>
  );
}

function PhotoPicker({ label, onFile }: { label: string; onFile: (file: File) => void }) {
  return (
    <label className={`${buttonSecondary} cursor-pointer`}>
      {label}
      <input
        type="file"
        accept={RECIPE_IMAGE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0] ?? null;
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function readNonNegative(value: string) {
  const numeric = Number(value.replace(",", "."));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

export function RecetasView() {
  const t = useTranslations("recipes");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const localeValue = useLocale();
  const locale = isLocale(localeValue) ? localeValue : "es";
  const [recipes, setRecipes] = useState<Receta[]>([]);
  const [products, setProducts] = useState<Producto[]>([]);
  const [sharedIds, setSharedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<MealType | "all">("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Receta | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [recipeResult, productResult, sharedResult] = await Promise.all([
      supabase.from("recetas").select("*").order("created_at", { ascending: false }),
      supabase.from("productos").select("*").order("nombre"),
      supabase.from("recetas_globales").select("origen_receta_id"),
    ]);
    if (recipeResult.error || productResult.error) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    const parsed = parseRecetas(recipeResult.data);
    setRecipes(parsed);
    setViewing((current) => {
      if (!current) return null;
      return parsed.find((recipe) => recipe.id === current.id) ?? null;
    });
    setProducts(parseProductos(productResult.data));
    if (!sharedResult.error && Array.isArray(sharedResult.data)) {
      const ids = sharedResult.data.flatMap((row) => {
        const record = asRecord(row);
        const id = record ? asString(record.origen_receta_id) : "";
        return id ? [id] : [];
      });
      setSharedIds(new Set(ids));
    }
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

  useEffect(() => {
    if (!draft?.imagen_file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(draft.imagen_file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [draft?.imagen_file]);

  const visible = recipes.filter((recipe) => filter === "all" || recipe.tipo_comida === filter);
  const draftPreview = previewUrl ?? draft?.imagen_url ?? null;

  function storageError(message: string | null) {
    if (!message || message === "invalid") return t("photoInvalid");
    const lower = message.toLowerCase();
    if (lower.includes("bucket") || lower.includes("row-level") || lower.includes("storage")) {
      return t("missingBucket");
    }
    return common("error");
  }

  function shareError(message: string) {
    const lower = message.toLowerCase();
    if (
      lower.includes("recetas_globales") ||
      lower.includes("origen_receta") ||
      lower.includes("imagen_url") ||
      lower.includes("ingredientes_globales")
    ) {
      return t("missingShare");
    }
    return common("error");
  }

  function pickDraftPhoto(file: File) {
    if (!isRecipeImage(file)) {
      setError(t("photoInvalid"));
      return;
    }
    setError("");
    setDraft((current) => (current ? { ...current, imagen_file: file } : current));
  }

  function openCreate() {
    setEditingId(null);
    setDraft(emptyDraft());
    setError("");
  }

  function openEdit(recipe: Receta) {
    setEditingId(recipe.id);
    setDraft({
      nombre: recipe.nombre,
      tipo_comida: recipe.tipo_comida,
      tiempo_min: String(recipe.tiempo_min),
      ingredientes: recipe.ingredientes.map((ingredient) => ({
        producto_id: ingredient.producto_id ?? "",
        nombre: ingredient.nombre,
        gramos_base: String(ingredient.gramos_base),
        kcal_100g: String(ingredient.kcal_100g),
        proteinas_100g: String(ingredient.proteinas_100g),
        hidratos_100g: String(ingredient.hidratos_100g),
        grasas_100g: String(ingredient.grasas_100g),
      })),
      preparacion: recipe.preparacion.length > 0 ? recipe.preparacion : [""],
      imagen_url: recipe.imagen_url,
      imagen_file: null,
    });
    setError("");
  }

  function fillFromProduct(index: number, productId: string) {
    if (!draft) return;
    const product = products.find((item) => item.id === productId);
    const ingredientes = draft.ingredientes.map((ingredient, ingredientIndex) => {
      if (ingredientIndex !== index) return ingredient;
      if (!product) return { ...ingredient, producto_id: "" };
      return {
        ...ingredient,
        producto_id: product.id,
        nombre: product.nombre,
        kcal_100g: String(product.kcal_100g),
        proteinas_100g: String(product.proteinas_100g),
        hidratos_100g: String(product.hidratos_100g),
        grasas_100g: String(product.grasas_100g),
      };
    });
    setDraft({ ...draft, ingredientes });
  }

  async function save() {
    if (!draft) return;
    const tiempo = readNonNegative(draft.tiempo_min);
    const ingredientes: Ingredient[] = [];
    for (const ingredient of draft.ingredientes) {
      const grams = readNonNegative(ingredient.gramos_base);
      const kcal = readNonNegative(ingredient.kcal_100g);
      const proteinas = readNonNegative(ingredient.proteinas_100g);
      const hidratos = readNonNegative(ingredient.hidratos_100g);
      const grasas = readNonNegative(ingredient.grasas_100g);
      if (!ingredient.nombre.trim() || grams === null || grams <= 0 || kcal === null || proteinas === null || hidratos === null || grasas === null) {
        setError(common("required"));
        return;
      }
      ingredientes.push({
        producto_id: ingredient.producto_id || null,
        nombre: ingredient.nombre.trim(),
        gramos_base: grams,
        kcal_100g: kcal,
        proteinas_100g: proteinas,
        hidratos_100g: hidratos,
        grasas_100g: grasas,
      });
    }
    if (!draft.nombre.trim() || tiempo === null || ingredientes.length === 0) {
      setError(common("required"));
      return;
    }
    setWorking(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setWorking(false);
      return;
    }
    let imagenUrl = draft.imagen_file ? null : draft.imagen_url;
    if (draft.imagen_file) {
      const uploaded = await uploadRecipeImage(supabase, data.user.id, draft.imagen_file);
      if (!uploaded.url) {
        setError(storageError(uploaded.error));
        setWorking(false);
        return;
      }
      imagenUrl = uploaded.url;
    }
    const previousUrl = editingId ? (recipes.find((recipe) => recipe.id === editingId)?.imagen_url ?? null) : null;
    const remembered = await rememberIngredients(supabase, data.user.id, stockFromIngredients(ingredientes));
    if (remembered.error) {
      setError(common("error"));
      setWorking(false);
      return;
    }
    const linked = ingredientes.map((ingredient) => ({
      ...ingredient,
      producto_id: remembered.ids.get(normalizeName(ingredient.nombre)) ?? ingredient.producto_id,
    }));
    const payload = {
      nombre: draft.nombre.trim(),
      tipo_comida: draft.tipo_comida,
      tiempo_min: Math.round(tiempo),
      ingredientes: linked,
      preparacion: draft.preparacion.map((step) => step.trim()).filter(Boolean),
      imagen_url: imagenUrl,
    };
    const result = editingId
      ? await supabase.from("recetas").update(payload).eq("id", editingId)
      : await supabase.from("recetas").insert({ ...payload, user_id: data.user.id });
    if (result.error) {
      setError(result.error.message.includes("imagen_url") ? t("missingBucket") : common("error"));
      setWorking(false);
      return;
    }
    if (previousUrl && previousUrl !== imagenUrl) {
      await deleteRecipeImage(supabase, data.user.id, previousUrl);
    }
    setWorking(false);
    setDraft(null);
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function addToShopping(recipe: Receta) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const result = await addMissingToShopping(supabase, data.user.id, stockFromIngredients(recipe.ingredientes));
    if (result.error) {
      setError(common("error"));
      return;
    }
    setError("");
    setStatus(result.added > 0 ? t("addedToShopping", { count: result.added }) : t("alreadyOnList"));
    notifyDataChanged();
  }

  async function remove(id: string) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    const current = recipes.find((recipe) => recipe.id === id);
    const { error: deleteError } = await supabase.from("recetas").delete().eq("id", id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    if (data.user && current?.imagen_url) {
      await deleteRecipeImage(supabase, data.user.id, current.imagen_url);
    }
    setViewing(null);
    setStatus(t("deleted"));
    notifyDataChanged();
  }

  async function setRecipeImage(recipe: Receta, file: File | null) {
    if (file && !isRecipeImage(file)) {
      setError(t("photoInvalid"));
      return;
    }
    setWorking(true);
    setError("");
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setWorking(false);
      return;
    }
    let nextUrl: string | null = null;
    if (file) {
      const uploaded = await uploadRecipeImage(supabase, data.user.id, file);
      if (!uploaded.url) {
        setError(storageError(uploaded.error));
        setWorking(false);
        return;
      }
      nextUrl = uploaded.url;
    }
    const { error: updateError } = await supabase.from("recetas").update({ imagen_url: nextUrl }).eq("id", recipe.id);
    if (updateError) {
      setError(updateError.message.includes("imagen_url") ? t("missingBucket") : common("error"));
      setWorking(false);
      return;
    }
    if (recipe.imagen_url && recipe.imagen_url !== nextUrl) {
      await deleteRecipeImage(supabase, data.user.id, recipe.imagen_url);
    }
    setViewing({ ...recipe, imagen_url: nextUrl });
    setStatus(t("saved"));
    setWorking(false);
    notifyDataChanged();
  }

  async function share(recipe: Receta) {
    const already = sharedIds.has(recipe.id);
    if (!already && !window.confirm(t("shareConfirm"))) return;
    setWorking(true);
    setError("");
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setWorking(false);
      return;
    }
    const message = await shareRecipe(supabase, data.user.id, locale, recipe);
    if (message) {
      setError(shareError(message));
      setWorking(false);
      return;
    }
    setSharedIds((current) => new Set(current).add(recipe.id));
    setStatus(already ? t("shareUpdated") : t("shared"));
    setWorking(false);
    notifyDataChanged();
  }

  const viewingTotals = viewing ? recipeTotals(viewing.ingredientes) : null;

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" className={`${buttonPrimary} w-full sm:w-auto`} onClick={() => setAiOpen(true)}>
              <Sparkles className="h-5 w-5" aria-hidden />
              {t("aiButton")}
            </button>
            <button type="button" className={`${buttonSecondary} w-full sm:w-auto`} onClick={openVideoModal}>
              {t("fromVideo")}
            </button>
            <button type="button" className={`${buttonSecondary} w-full sm:w-auto`} onClick={openCreate}>
              {t("addRecipe")}
            </button>
          </div>
        }
      />
      <Status>{status}</Status>
      {error && !draft ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <FilterChip active={filter === "all"} label={common("all")} onClick={() => setFilter("all")} />
        {MEAL_TYPES.map((meal) => (
          <FilterChip
            key={meal}
            active={filter === meal}
            label={meals(meal)}
            onClick={() => setFilter(meal)}
          />
        ))}
      </div>
      {loading ? <p className={mutedText}>{common("loading")}</p> : null}
      {!loading && visible.length === 0 ? <EmptyState>{t("empty")}</EmptyState> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {visible.map((recipe) => {
          const totals = recipeTotals(recipe.ingredientes);
          return (
            <QuickCard
              key={recipe.id}
              title={recipe.nombre}
              kicker={`${meals(recipe.tipo_comida)} · ${recipe.tiempo_min} ${common("minutes")}${sharedIds.has(recipe.id) ? ` · ${t("sharedBadge")}` : ""}`}
              kcal={Math.round(totals.kcal)}
              image={recipe.imagen_url}
              onClick={() => setViewing(recipe)}
            />
          );
        })}
      </div>
      {viewing ? (
        <Modal
          title={viewing.nombre}
          onClose={() => setViewing(null)}
          footer={
            <div className="grid gap-2">
              <button
                type="button"
                className={`${buttonPrimary} w-full`}
                disabled={working}
                onClick={() => addToShopping(viewing)}
              >
                {t("addToShopping")}
              </button>
              <button
                type="button"
                className={`${buttonSecondary} w-full`}
                disabled={working}
                onClick={() => share(viewing)}
              >
                {sharedIds.has(viewing.id) ? t("updateShare") : t("share")}
              </button>
              <p className="text-center text-sm text-muted">{t("shoppingHint")}</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={buttonSecondary}
                  disabled={working}
                  onClick={() => {
                    const recipe = viewing;
                    setViewing(null);
                    openEdit(recipe);
                  }}
                >
                  {common("edit")}
                </button>
                <button
                  type="button"
                  className={buttonDanger}
                  disabled={working}
                  onClick={() => remove(viewing.id)}
                >
                  {common("delete")}
                </button>
              </div>
            </div>
          }
        >
          <div className="space-y-5">
            <p className={eyebrowClass}>
              {meals(viewing.tipo_comida)} · {viewing.tiempo_min} {common("minutes")}
              {sharedIds.has(viewing.id) ? ` · ${t("sharedBadge")}` : ""}
            </p>
            <RecipeHero
              src={viewing.imagen_url}
              alt={viewing.nombre}
              addLabel={t("addPhoto")}
              changeLabel={t("changePhoto")}
              removeLabel={t("removePhoto")}
              onFile={(file) => void setRecipeImage(viewing, file)}
              onRemove={() => void setRecipeImage(viewing, null)}
            />
            {viewingTotals ? (
              <MacroLine
                kcal={Math.round(viewingTotals.kcal)}
                proteinas={viewingTotals.proteinas}
                hidratos={viewingTotals.hidratos}
                grasas={viewingTotals.grasas}
              />
            ) : null}
            <section>
              <SectionLabel>{t("ingredients")}</SectionLabel>
              <div className="mt-2">
                <IngredientSheet
                  items={viewing.ingredientes.map((ingredient) => ({
                    name: ingredient.nombre,
                    grams: ingredient.gramos_base,
                  }))}
                />
              </div>
            </section>
            <section>
              <SectionLabel>{t("steps")}</SectionLabel>
              <div className="mt-2">
                <StepSheet steps={viewing.preparacion} />
              </div>
            </section>
            <p className="text-sm text-muted">{t("shareHint")}</p>
            {error ? <p className={errorText}>{error}</p> : null}
          </div>
        </Modal>
      ) : null}
      {aiOpen ? (
        <RecipeAiModal
          products={products}
          recipes={recipes}
          onClose={() => setAiOpen(false)}
          onReady={(recipe) => {
            setEditingId(null);
            setDraft({
              nombre: recipe.nombre,
              tipo_comida: recipe.tipo_comida,
              tiempo_min: String(recipe.tiempo_min),
              ingredientes: recipe.ingredientes.map((ingredient) => ({
                producto_id: ingredient.producto_id ?? "",
                nombre: ingredient.nombre,
                gramos_base: String(ingredient.gramos_base),
                kcal_100g: String(ingredient.kcal_100g),
                proteinas_100g: String(ingredient.proteinas_100g),
                hidratos_100g: String(ingredient.hidratos_100g),
                grasas_100g: String(ingredient.grasas_100g),
              })),
              preparacion: recipe.preparacion.length > 0 ? recipe.preparacion : [""],
              imagen_url: null,
              imagen_file: null,
            });
            setError("");
            setAiOpen(false);
          }}
        />
      ) : null}
      {draft ? (
        <Modal title={editingId ? t("editRecipe") : t("addRecipe")} onClose={() => setDraft(null)}>
          <div className="grid gap-3">
            <div className="grid gap-2">
              <span className="text-sm font-semibold text-ink">{t("photo")}</span>
              <RecipePhoto src={draftPreview} alt={draft.nombre || t("photo")} />
              <p className="text-sm text-muted">{t("photoHint")}</p>
              <div className="flex flex-wrap gap-2">
                <PhotoPicker label={draftPreview ? t("changePhoto") : t("addPhoto")} onFile={pickDraftPhoto} />
                {draftPreview ? (
                  <button
                    type="button"
                    className={buttonDanger}
                    onClick={() => setDraft({ ...draft, imagen_url: null, imagen_file: null })}
                  >
                    {t("removePhoto")}
                  </button>
                ) : null}
              </div>
            </div>
            <Field label={common("name")}>
              <input
                className={inputClass}
                value={draft.nombre}
                onChange={(event) => setDraft({ ...draft, nombre: event.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <MealSelect
                label={t("mealType")}
                value={draft.tipo_comida}
                onChange={(tipo_comida) => setDraft({ ...draft, tipo_comida })}
              />
              <Field label={t("time")}>
                <input
                  className={inputClass}
                  inputMode="numeric"
                  value={draft.tiempo_min}
                  onChange={(event) => setDraft({ ...draft, tiempo_min: event.target.value })}
                />
              </Field>
            </div>
            <h3 className="font-medium">{t("ingredients")}</h3>
            {draft.ingredientes.map((ingredient, index) => (
              <div key={`draft-ingredient-${index}`} className="grid gap-2 rounded-2xl border border-line bg-background p-3">
                <Field label={t("productLink")}>
                  <select
                    className={inputClass}
                    value={ingredient.producto_id}
                    onChange={(event) => fillFromProduct(index, event.target.value)}
                  >
                    <option value="">{t("none")}</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.nombre}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={common("name")}>
                  <input
                    className={inputClass}
                    value={ingredient.nombre}
                    onChange={(event) => {
                      const ingredientes = draft.ingredientes.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, nombre: event.target.value } : item,
                      );
                      setDraft({ ...draft, ingredientes });
                    }}
                  />
                </Field>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["gramos_base", t("baseGrams")],
                      ["kcal_100g", common("kcalPer100")],
                      ["proteinas_100g", common("proteinPer100")],
                      ["hidratos_100g", common("carbsPer100")],
                      ["grasas_100g", common("fatPer100")],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} label={label}>
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={ingredient[key]}
                        onChange={(event) => {
                          const ingredientes = draft.ingredientes.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, [key]: event.target.value } : item,
                          );
                          setDraft({ ...draft, ingredientes });
                        }}
                      />
                    </Field>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => setDraft({ ...draft, ingredientes: [...draft.ingredientes, blankIngredient()] })}
            >
              {t("addIngredient")}
            </button>
            <h3 className="font-medium">{t("steps")}</h3>
            {draft.preparacion.map((step, index) => (
              <Field key={`draft-step-${index}`} label={t("stepLabel", { number: index + 1 })}>
                <input
                  className={inputClass}
                  value={step}
                  onChange={(event) => {
                    const preparacion = draft.preparacion.map((item, itemIndex) =>
                      itemIndex === index ? event.target.value : item,
                    );
                    setDraft({ ...draft, preparacion });
                  }}
                />
              </Field>
            ))}
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => setDraft({ ...draft, preparacion: [...draft.preparacion, ""] })}
            >
              {t("addStep")}
            </button>
          </div>
          {error ? <p className={`mt-3 ${errorText}`}>{error}</p> : null}
          <div className="mt-4 flex gap-2">
            <button type="button" className={buttonPrimary} disabled={working} onClick={() => void save()}>
              {common("save")}
            </button>
            <button type="button" className={buttonSecondary} onClick={() => setDraft(null)}>
              {common("cancel")}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
