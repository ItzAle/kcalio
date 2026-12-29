"use client";

import { ImagePlus, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CookMethodPicker,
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
  ListSkeleton,
  PageHeader,
  Status,
  formatCookMethods,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  errorText,
  eyebrowClass,
  inputClass,
} from "@/components/ui";
import { RecipeAiModal } from "@/components/RecipeAiModal";
import { RecipeSource } from "@/components/RecipeSource";
import { shareRecipe } from "@/lib/community";
import { DATA_EVENT, notifyDataChanged, openVideoModal } from "@/lib/events";
import { deleteRecipeImage, isRecipeImage, RECIPE_IMAGE_ACCEPT, uploadRecipeImage } from "@/lib/images";
import { normalizeName } from "@/lib/ingest";
import { formatNumber } from "@/lib/format";
import {
  addSelectedToShopping,
  listedMatch,
  loadListedStock,
  rememberIngredients,
  stockFromIngredients,
  type ListedStock,
} from "@/lib/pantry";
import { recipeTotals } from "@/lib/nutrition";
import { asRecord, asString, parseProductos, parseRecetas } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import {
  COOK_METHODS,
  isLocale,
  MEAL_TYPES,
  type CookMethod,
  type Ingredient,
  type MealType,
  type Producto,
  type Receta,
  type Unit,
} from "@/lib/types";

type ShoppingPickItem = {
  key: string;
  nombre: string;
  cantidad: number;
  unidad: Unit;
  listed: ListedStock | null;
  selected: boolean;
};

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
  metodos_coccion: CookMethod[];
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
    metodos_coccion: [],
    tiempo_min: "20",
    ingredientes: [blankIngredient()],
    preparacion: [""],
    imagen_url: null,
    imagen_file: null,
  };
}

function RecipePhoto({ src, alt }: { src: string | null; alt: string }) {
  return (
    <span className="block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-background">
      {src ? <img src={src} alt={alt} className="h-full w-full object-cover" /> : null}
    </span>
  );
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
      <label className="flex aspect-[16/10] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-background text-center">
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
    <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-background">
      <img src={src} alt={alt} className="h-full w-full object-cover" />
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

function recipeMatchesQuery(recipe: Receta, query: string) {
  const needle = normalizeName(query);
  if (!needle) return true;
  if (normalizeName(recipe.nombre).includes(needle)) return true;
  return recipe.ingredientes.some((ingredient) => normalizeName(ingredient.nombre).includes(needle));
}

export function RecetasView() {
  const t = useTranslations("recipes");
  const common = useTranslations("common");
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const units = useTranslations("units");
  const localeValue = useLocale();
  const locale = isLocale(localeValue) ? localeValue : "es";
  const [recipes, setRecipes] = useState<Receta[]>([]);
  const [products, setProducts] = useState<Producto[]>([]);
  const [sharedIds, setSharedIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<MealType | "all">("all");
  const [methodFilter, setMethodFilter] = useState<CookMethod | "all">("all");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Receta | null>(null);
  const [shoppingPick, setShoppingPick] = useState<ShoppingPickItem[] | null>(null);
  const imagenFile = draft?.imagen_file ?? null;
  const filePreview = useMemo(() => {
    if (!imagenFile) return null;
    return URL.createObjectURL(imagenFile);
  }, [imagenFile]);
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
      const message = recipeResult.error?.message ?? "";
      setError(message.includes("metodos_coccion") ? t("missingCookSchema") : common("error"));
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
  }, [common, t]);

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
    return () => {
      if (filePreview) URL.revokeObjectURL(filePreview);
    };
  }, [filePreview]);

  const searched = recipes.filter((recipe) => recipeMatchesQuery(recipe, query));
  const methodMatched =
    methodFilter === "all"
      ? searched
      : searched.filter((recipe) => recipe.metodos_coccion.includes(methodFilter));
  const mealCounts = MEAL_TYPES.reduce(
    (counts, meal) => {
      counts[meal] = methodMatched.filter((recipe) => recipe.tipo_comida === meal).length;
      return counts;
    },
    {} as Record<MealType, number>,
  );
  const mealMatched = searched.filter((recipe) => filter === "all" || recipe.tipo_comida === filter);
  const methodCounts = COOK_METHODS.reduce(
    (counts, method) => {
      counts[method] = mealMatched.filter((recipe) => recipe.metodos_coccion.includes(method)).length;
      return counts;
    },
    {} as Record<CookMethod, number>,
  );
  const visible = mealMatched.filter(
    (recipe) => methodFilter === "all" || recipe.metodos_coccion.includes(methodFilter),
  );
  const grouped = MEAL_TYPES.flatMap((meal) => {
    const items = visible.filter((recipe) => recipe.tipo_comida === meal);
    return items.length > 0 ? [{ meal, items }] : [];
  });
  const draftPreview = filePreview ?? draft?.imagen_url ?? null;
  const searching = query.trim().length > 0;

  function recipeCards(items: Receta[]) {
    return items.map((recipe) => {
      const totals = recipeTotals(recipe.ingredientes);
      const methods = formatCookMethods(recipe.metodos_coccion, cookMethods);
      return (
        <QuickCard
          key={recipe.id}
          title={recipe.nombre}
          kicker={`${recipe.tiempo_min} ${common("minutes")}${methods ? ` · ${methods}` : ""}`}
          kcal={Math.round(totals.kcal)}
          image={recipe.imagen_url}
          mealType={recipe.tipo_comida}
          onClick={() => setViewing(recipe)}
        />
      );
    });
  }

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
    if (lower.includes("metodos_coccion")) return t("missingCookSchema");
    if (
      lower.includes("recetas_globales") ||
      lower.includes("origen_receta") ||
      lower.includes("imagen_url") ||
      lower.includes("enlace") ||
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
      metodos_coccion: recipe.metodos_coccion,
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
      nombre: draft.nombre.trim().slice(0, 120),
      tipo_comida: draft.tipo_comida,
      metodos_coccion: draft.metodos_coccion,
      tiempo_min: Math.round(tiempo),
      ingredientes: linked,
      preparacion: draft.preparacion.map((step) => step.trim().slice(0, 400)).filter(Boolean).slice(0, 40),
      imagen_url: imagenUrl,
    };
    const result = editingId
      ? await supabase.from("recetas").update(payload).eq("id", editingId).eq("user_id", data.user.id)
      : await supabase.from("recetas").insert({ ...payload, user_id: data.user.id });
    if (result.error) {
      setError(
        result.error.message.includes("imagen_url")
          ? t("missingBucket")
          : result.error.message.includes("metodos_coccion")
            ? t("missingCookSchema")
            : common("error"),
      );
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

  async function openShoppingPick(recipe: Receta) {
    setWorking(true);
    setError("");
    const supabase = createClient();
    const listed = await loadListedStock(supabase);
    setWorking(false);
    if (listed.error) {
      setError(common("error"));
      return;
    }
    const picks = new Map<string, ShoppingPickItem>();
    for (const item of stockFromIngredients(recipe.ingredientes)) {
      const key = normalizeName(item.nombre);
      if (!key || picks.has(key)) continue;
      const match = listedMatch(listed.items, item.nombre);
      picks.set(key, {
        key,
        nombre: item.nombre,
        cantidad: item.cantidad,
        unidad: item.unidad,
        listed: match,
        selected: match === null,
      });
    }
    setShoppingPick([...picks.values()]);
  }

  async function confirmShoppingPick() {
    if (!shoppingPick) return;
    const selected = shoppingPick.filter((item) => item.selected);
    if (selected.length === 0) {
      setError(t("shoppingPickNone"));
      return;
    }
    setWorking(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setWorking(false);
      return;
    }
    const selectedKeys = new Set(selected.map((item) => item.key));
    const source = viewing
      ? stockFromIngredients(viewing.ingredientes).filter((item) => selectedKeys.has(normalizeName(item.nombre)))
      : selected.map((item) => ({
          nombre: item.nombre,
          categoria: "otros" as const,
          kcal_100g: 0,
          proteinas_100g: 0,
          hidratos_100g: 0,
          grasas_100g: 0,
          cantidad: item.cantidad,
          unidad: item.unidad,
        }));
    const result = await addSelectedToShopping(supabase, data.user.id, source);
    setWorking(false);
    if (result.error) {
      setError(common("error"));
      return;
    }
    setShoppingPick(null);
    setError("");
    if (result.added > 0 && result.increased > 0) {
      setStatus(t("addedAndIncreased", { added: result.added, increased: result.increased }));
    } else if (result.increased > 0) {
      setStatus(t("increasedShopping", { count: result.increased }));
    } else {
      setStatus(t("addedToShopping", { count: result.added }));
    }
    notifyDataChanged();
  }

  async function remove(id: string) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    const current = recipes.find((recipe) => recipe.id === id);
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase.from("recetas").delete().eq("id", id).eq("user_id", data.user.id);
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
    const { error: updateError } = await supabase
      .from("recetas")
      .update({ imagen_url: nextUrl })
      .eq("id", recipe.id)
      .eq("user_id", data.user.id);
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
      <input
        className={`${inputClass} mb-4`}
        value={query}
        placeholder={t("searchPlaceholder")}
        aria-label={common("search")}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <FilterChip
          active={filter === "all"}
          label={loading ? common("all") : t("filterCount", { label: common("all"), count: methodMatched.length })}
          onClick={() => setFilter("all")}
        />
        {MEAL_TYPES.map((meal) => (
          <FilterChip
            key={meal}
            active={filter === meal}
            label={loading ? meals(meal) : t("filterCount", { label: meals(meal), count: mealCounts[meal] })}
            onClick={() => setFilter(meal)}
          />
        ))}
      </div>
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <FilterChip
          active={methodFilter === "all"}
          label={loading ? common("all") : t("filterCount", { label: common("all"), count: mealMatched.length })}
          onClick={() => setMethodFilter("all")}
        />
        {COOK_METHODS.map((method) => (
          <FilterChip
            key={method}
            active={methodFilter === method}
            label={
              loading
                ? cookMethods(method)
                : t("filterCount", { label: cookMethods(method), count: methodCounts[method] })
            }
            onClick={() => setMethodFilter(method)}
          />
        ))}
      </div>
      {loading ? <ListSkeleton columns label={common("loading")} /> : null}
      {!loading && recipes.length === 0 ? <EmptyState>{t("emptyLibrary")}</EmptyState> : null}
      {!loading && recipes.length > 0 && visible.length === 0 ? (
        <EmptyState>{searching ? t("noResults") : methodFilter !== "all" ? t("emptyCook") : t("empty")}</EmptyState>
      ) : null}
      {!loading && visible.length > 0 && filter === "all" ? (
        <div className="grid gap-6">
          {grouped.map((group) => (
            <section key={group.meal}>
              <SectionLabel>{t("groupTitle", { meal: meals(group.meal), count: group.items.length })}</SectionLabel>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{recipeCards(group.items)}</div>
            </section>
          ))}
        </div>
      ) : null}
      {!loading && visible.length > 0 && filter !== "all" ? (
        <div className="grid gap-2 sm:grid-cols-2">{recipeCards(visible)}</div>
      ) : null}
      {viewing && !shoppingPick ? (
        <Modal
          title={viewing.nombre}
          onClose={() => setViewing(null)}
          footer={
            <div className="grid gap-2">
              <button
                type="button"
                className={`${buttonPrimary} w-full`}
                disabled={working}
                onClick={() => void openShoppingPick(viewing)}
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
              {viewing.metodos_coccion.length > 0
                ? ` · ${formatCookMethods(viewing.metodos_coccion, cookMethods)}`
                : ""}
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
            <RecipeSource url={viewing.enlace} />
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
            {error ? <p className={errorText}>{error}</p> : null}
          </div>
        </Modal>
      ) : null}
      {shoppingPick ? (
        <Modal
          title={t("shoppingPickTitle")}
          onClose={() => {
            setShoppingPick(null);
            setError("");
          }}
          footer={
            <div className="grid gap-2">
              <button
                type="button"
                className={`${buttonPrimary} w-full`}
                disabled={working}
                onClick={() => void confirmShoppingPick()}
              >
                {t("shoppingPickConfirm")}
              </button>
              <button
                type="button"
                className={`${buttonSecondary} w-full`}
                disabled={working}
                onClick={() => {
                  setShoppingPick(null);
                  setError("");
                }}
              >
                {common("cancel")}
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            <ul className="overflow-hidden rounded-2xl border border-line bg-background">
              {shoppingPick.map((item) => (
                <li key={item.key} className="border-t border-line first:border-t-0">
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 accent-lime"
                      checked={item.selected}
                      onChange={() =>
                        setShoppingPick((current) =>
                          current
                            ? current.map((entry) =>
                                entry.key === item.key ? { ...entry, selected: !entry.selected } : entry,
                              )
                            : current,
                        )
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-3">
                        <span className="break-words font-semibold">{item.nombre}</span>
                        <span className="shrink-0 font-display text-2xl font-bold leading-none text-kcal">
                          {formatNumber(item.cantidad, locale, 0)}
                          <span className="ml-1 text-sm font-semibold text-muted">{units(item.unidad)}</span>
                        </span>
                      </span>
                      {item.listed ? (
                        <span className="mt-1 block text-sm text-muted">
                          {t("shoppingOnList", {
                            amount: formatNumber(
                              item.listed.cantidad,
                              locale,
                              Number.isInteger(item.listed.cantidad) ? 0 : 1,
                            ),
                            unit: units(item.listed.unidad),
                          })}{" "}
                          {t("shoppingAddMore")}
                        </span>
                      ) : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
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
              metodos_coccion: recipe.metodos_coccion,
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
                maxLength={120}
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
            <CookMethodPicker
              label={t("cookMethods")}
              value={draft.metodos_coccion}
              onChange={(metodos_coccion) => setDraft({ ...draft, metodos_coccion })}
            />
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
                  maxLength={400}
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
              onClick={() =>
                setDraft({
                  ...draft,
                  preparacion: draft.preparacion.length >= 40 ? draft.preparacion : [...draft.preparacion, ""],
                })
              }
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
