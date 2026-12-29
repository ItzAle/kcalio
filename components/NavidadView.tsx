"use client";

import { ExternalLink, FileSpreadsheet, Link2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { GeneratePulse } from "@/components/GeneratePulse";
import {
  CategorySelect,
  EmptyState,
  Field,
  FilterChip,
  Modal,
  ListSkeleton,
  PageHeader,
  SectionLabel,
  Status,
  UnitSelect,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  eyebrowClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { jobErrorCode, postJob } from "@/lib/poll-job";
import { downloadNavidadExcel } from "@/lib/navidad-export";
import { parseDishUrl, purposeForItem, syncNavidadCompra } from "@/lib/navidad";
import { parseNavidadIngest, type NavidadIngestResult } from "@/lib/navidad-ingest";
import { parseNavidadCompra, parseNavidadPlatos } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import {
  CATEGORIES,
  DISH_TYPES,
  isDishType,
  isLocale,
  isUnit,
  type Category,
  type DishType,
  type NavidadCompraItem,
  type NavidadPlato,
  type Unit,
} from "@/lib/types";

type IngredientDraft = {
  nombre: string;
  cantidad: string;
  unidad: Unit;
  categoria: Category;
};

type DishDraft = {
  nombre: string;
  tipo: DishType;
  enlace: string;
  raciones: string;
  notas: string;
  ingredientes: IngredientDraft[];
};

function blankIngredient(): IngredientDraft {
  return { nombre: "", cantidad: "1", unidad: "ud", categoria: "otros" };
}

function emptyDraft(): DishDraft {
  return {
    nombre: "",
    tipo: "canape",
    enlace: "",
    raciones: "8",
    notas: "",
    ingredientes: [blankIngredient()],
  };
}

function draftFromIngest(url: string, result: NavidadIngestResult): DishDraft {
  return {
    nombre: result.nombre,
    tipo: result.tipo,
    enlace: url,
    raciones: String(result.raciones),
    notas: result.notas,
    ingredientes: result.ingredientes.map((ingredient) => ({
      nombre: ingredient.nombre,
      cantidad: String(ingredient.cantidad),
      unidad: ingredient.unidad,
      categoria: ingredient.categoria,
    })),
  };
}

function draftFromDish(dish: NavidadPlato): DishDraft {
  return {
    nombre: dish.nombre,
    tipo: dish.tipo,
    enlace: dish.enlace ?? "",
    raciones: String(dish.raciones),
    notas: dish.notas ?? "",
    ingredientes:
      dish.ingredientes.length > 0
        ? dish.ingredientes.map((ingredient) => ({
            nombre: ingredient.nombre,
            cantidad: String(ingredient.cantidad),
            unidad: ingredient.unidad,
            categoria: ingredient.categoria,
          }))
        : [blankIngredient()],
  };
}

function missingNavidadTables(message: string) {
  return message.includes("navidad_");
}

export function NavidadView() {
  const t = useTranslations("christmas");
  const common = useTranslations("common");
  const categories = useTranslations("categories");
  const units = useTranslations("units");
  const locale = useLocale();
  const abortRef = useRef<AbortController | null>(null);
  const [tab, setTab] = useState<"dishes" | "shopping">("dishes");
  const [dishes, setDishes] = useState<NavidadPlato[]>([]);
  const [shopping, setShopping] = useState<NavidadCompraItem[]>([]);
  const [manualDraft, setManualDraft] = useState<DishDraft | null>(null);
  const [batch, setBatch] = useState<DishDraft[] | null>(null);
  const [batchIndex, setBatchIndex] = useState(0);
  const draft = batch?.[batchIndex] ?? manualDraft;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [imported, setImported] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [extraName, setExtraName] = useState("");
  const [extraPurpose, setExtraPurpose] = useState("");
  const [extraCategory, setExtraCategory] = useState<Category>("otros");
  const [extraAmount, setExtraAmount] = useState("1");
  const [extraUnit, setExtraUnit] = useState<Unit>("ud");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [dishResult, shopResult] = await Promise.all([
      supabase.from("navidad_platos").select("*, navidad_ingredientes(*)").order("created_at"),
      supabase.from("navidad_compra").select("*").order("created_at"),
    ]);
    if (dishResult.error || shopResult.error) {
      const message = dishResult.error?.message ?? shopResult.error?.message ?? "";
      setError(missingNavidadTables(message) ? t("missingTables") : common("error"));
      setLoading(false);
      return;
    }
    setDishes(parseNavidadPlatos(dishResult.data));
    setShopping(parseNavidadCompra(shopResult.data));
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

  function setDraft(next: DishDraft | null) {
    if (batch) {
      if (!next) {
        setBatch(null);
        setBatchIndex(0);
        return;
      }
      setBatch((current) => current?.map((item, index) => (index === batchIndex ? next : item)) ?? null);
      return;
    }
    setManualDraft(next);
  }

  function openCreate() {
    setBatch(null);
    setBatchIndex(0);
    setEditingId(null);
    setImported(false);
    setManualDraft(emptyDraft());
    setError("");
  }

  function openEdit(dish: NavidadPlato) {
    setBatch(null);
    setBatchIndex(0);
    setEditingId(dish.id);
    setImported(false);
    setManualDraft(draftFromDish(dish));
    setError("");
  }

  function closeImport() {
    abortRef.current?.abort();
    abortRef.current = null;
    setImporting(false);
    setImportOpen(false);
    setImportError("");
  }

  function importFail(code: string) {
    if (code === "unauthorized") setImportError(t("unauthorized"));
    else if (code === "config") setImportError(t("config"));
    else if (code === "model") setImportError(t("model"));
    else if (code === "busy") setImportError(t("busyLink"));
    else if (code === "invalid_url") setImportError(t("invalidUrl"));
    else if (code === "unreadable") setImportError(t("unreadable"));
    else setImportError(t("linkFailed"));
    setImporting(false);
  }

  async function analyzeLink() {
    const parsed = parseDishUrl(importUrl);
    const url = parsed.url;
    if (!url || parsed.invalid) {
      setImportError(t("invalidUrl"));
      return;
    }
    if (!isLocale(locale)) {
      setImportError(t("linkFailed"));
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setImportError("");
    setImporting(true);
    try {
      const payload = await postJob(
        "/api/ingest-navidad",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, locale }),
          signal: controller.signal,
        },
        180_000,
      );
      const result = parseNavidadIngest(payload);
      if (result.length === 0) {
        importFail("unreadable");
        return;
      }
      setImportOpen(false);
      setImporting(false);
      setImportUrl("");
      setEditingId(null);
      setImported(true);
      setManualDraft(null);
      setBatch(result.map((dish) => draftFromIngest(url, dish)));
      setBatchIndex(0);
      setError("");
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      importFail(jobErrorCode(error));
    }
  }

  async function saveDish() {
    if (!draft) return;
    const nombre = draft.nombre.trim();
    const raciones = Number(draft.raciones.replace(",", "."));
    const link = parseDishUrl(draft.enlace);
    if (!nombre) {
      setError(common("required"));
      return;
    }
    if (!Number.isFinite(raciones) || raciones < 1) {
      setError(common("invalidNumber"));
      return;
    }
    if (link.invalid) {
      setError(t("invalidUrl"));
      return;
    }

    const ingredientes = draft.ingredientes.flatMap((ingredient) => {
      const ingredientName = ingredient.nombre.trim();
      const cantidad = Number(ingredient.cantidad.replace(",", "."));
      if (!ingredientName && !ingredient.cantidad.trim()) return [];
      return [{ ...ingredient, nombre: ingredientName, cantidad }];
    });
    if (
      ingredientes.some(
        (ingredient) => !ingredient.nombre || !Number.isFinite(ingredient.cantidad) || ingredient.cantidad <= 0,
      )
    ) {
      setError(t("needIngredient"));
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setSaving(false);
      return;
    }

    const payload = {
      nombre,
      tipo: draft.tipo,
      enlace: link.url,
      raciones: Math.round(raciones),
      notas: draft.notas.trim() || null,
    };

    let platoId = editingId;
    if (editingId) {
      const { error: updateError } = await supabase
        .from("navidad_platos")
        .update(payload)
        .eq("id", editingId)
        .eq("user_id", auth.user.id);
      if (updateError) {
        setError(missingNavidadTables(updateError.message) ? t("missingTables") : common("error"));
        setSaving(false);
        return;
      }
      const { error: deleteError } = await supabase.from("navidad_ingredientes").delete().eq("plato_id", editingId);
      if (deleteError) {
        setError(common("error"));
        setSaving(false);
        return;
      }
    } else {
      const { data, error: insertError } = await supabase
        .from("navidad_platos")
        .insert({ ...payload, user_id: auth.user.id })
        .select("id")
        .single();
      if (insertError || !data) {
        setError(insertError && missingNavidadTables(insertError.message) ? t("missingTables") : common("error"));
        setSaving(false);
        return;
      }
      platoId = data.id;
    }

    if (platoId && ingredientes.length > 0) {
      const { error: ingredientError } = await supabase.from("navidad_ingredientes").insert(
        ingredientes.map((ingredient) => ({
          user_id: auth.user.id,
          plato_id: platoId,
          nombre: ingredient.nombre,
          cantidad: ingredient.cantidad,
          unidad: ingredient.unidad,
          categoria: ingredient.categoria,
          notas: null,
        })),
      );
      if (ingredientError) {
        setError(common("error"));
        setSaving(false);
        return;
      }
    }

    const synced = await syncNavidadCompra(supabase, auth.user.id);
    if (synced.error) {
      setError(missingNavidadTables(synced.error) ? t("missingTables") : common("error"));
      setSaving(false);
      return;
    }

    setBatch(null);
    setBatchIndex(0);
    setManualDraft(null);
    setEditingId(null);
    setImported(false);
    setStatus(t("savedDish"));
    setSaving(false);
    notifyDataChanged();
  }

  function dropCurrentDish() {
    if (!batch || batch.length < 2) return;
    const next = batch.filter((_, index) => index !== batchIndex);
    setBatch(next);
    setBatchIndex((index) => Math.min(index, next.length - 1));
    setError("");
  }

  async function saveImportedDishes() {
    if (!batch || batch.length === 0) return;
    const prepared = batch.map((item) => {
      const nombre = item.nombre.trim();
      const raciones = Number(item.raciones.replace(",", "."));
      const link = parseDishUrl(item.enlace);
      const ingredientes = item.ingredientes.flatMap((ingredient) => {
        const ingredientName = ingredient.nombre.trim();
        const cantidad = Number(ingredient.cantidad.replace(",", "."));
        if (!ingredientName && !ingredient.cantidad.trim()) return [];
        return [{ ...ingredient, nombre: ingredientName, cantidad }];
      });
      return { nombre, raciones, link, notas: item.notas.trim() || null, tipo: item.tipo, ingredientes };
    });
    const invalidIndex = prepared.findIndex(
      (item) =>
        !item.nombre ||
        !Number.isFinite(item.raciones) ||
        item.raciones < 1 ||
        item.link.invalid ||
        item.ingredientes.some(
          (ingredient) => !ingredient.nombre || !Number.isFinite(ingredient.cantidad) || ingredient.cantidad <= 0,
        ),
    );
    if (invalidIndex >= 0) {
      const item = prepared[invalidIndex];
      setBatchIndex(invalidIndex);
      if (!item?.nombre) setError(common("required"));
      else if (!Number.isFinite(item.raciones) || item.raciones < 1) setError(common("invalidNumber"));
      else if (item.link.invalid) setError(t("invalidUrl"));
      else setError(t("needIngredient"));
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setSaving(false);
      return;
    }

    let saved = 0;
    for (const item of prepared) {
      const { data, error: insertError } = await supabase
        .from("navidad_platos")
        .insert({
          user_id: auth.user.id,
          nombre: item.nombre,
          tipo: item.tipo,
          enlace: item.link.url,
          raciones: Math.round(item.raciones),
          notas: item.notas,
        })
        .select("id")
        .single();
      if (insertError || !data) {
        await syncNavidadCompra(supabase, auth.user.id);
        if (saved > 0) {
          setBatch((current) => current?.slice(saved) ?? null);
          setBatchIndex(0);
          notifyDataChanged();
        }
        setError(insertError && missingNavidadTables(insertError.message) ? t("missingTables") : common("error"));
        setSaving(false);
        return;
      }
      if (item.ingredientes.length > 0) {
        const { error: ingredientError } = await supabase.from("navidad_ingredientes").insert(
          item.ingredientes.map((ingredient) => ({
            user_id: auth.user.id,
            plato_id: data.id,
            nombre: ingredient.nombre,
            cantidad: ingredient.cantidad,
            unidad: ingredient.unidad,
            categoria: ingredient.categoria,
            notas: null,
          })),
        );
        if (ingredientError) {
          await syncNavidadCompra(supabase, auth.user.id);
          setBatch((current) => current?.slice(saved + 1) ?? null);
          setBatchIndex(0);
          notifyDataChanged();
          setError(common("error"));
          setSaving(false);
          return;
        }
      }
      saved += 1;
    }

    const synced = await syncNavidadCompra(supabase, auth.user.id);
    if (synced.error) {
      setBatch(null);
      setBatchIndex(0);
      setManualDraft(null);
      setImported(false);
      setError(missingNavidadTables(synced.error) ? t("missingTables") : common("error"));
      setSaving(false);
      notifyDataChanged();
      return;
    }

    const count = prepared.length;
    setBatch(null);
    setBatchIndex(0);
    setManualDraft(null);
    setEditingId(null);
    setImported(false);
    setStatus(count > 1 ? t("savedDishes", { count }) : t("savedDish"));
    setSaving(false);
    notifyDataChanged();
  }

  async function deleteDish(dish: NavidadPlato) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { error: deleteError } = await supabase
      .from("navidad_platos")
      .delete()
      .eq("id", dish.id)
      .eq("user_id", auth.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    const synced = await syncNavidadCompra(supabase, auth.user.id);
    if (synced.error) {
      setError(common("error"));
      return;
    }
    setStatus(t("deletedDish"));
    notifyDataChanged();
  }

  async function addExtra() {
    const amount = Number(extraAmount.replace(",", "."));
    if (!extraName.trim() || !extraPurpose.trim()) {
      setError(common("required"));
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(common("invalidNumber"));
      return;
    }
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const { error: insertError } = await supabase.from("navidad_compra").insert({
      user_id: data.user.id,
      nombre: extraName.trim(),
      cantidad: amount,
      unidad: extraUnit,
      categoria: extraCategory,
      origen: "extra",
      comprado: false,
      notas: extraPurpose.trim(),
    });
    if (insertError) {
      setError(missingNavidadTables(insertError.message) ? t("missingTables") : common("error"));
      return;
    }
    setExtraName("");
    setExtraPurpose("");
    setExtraAmount("1");
    setStatus(t("savedShopping"));
    notifyDataChanged();
  }

  async function toggleBought(item: NavidadCompraItem) {
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("navidad_compra")
      .update({ comprado: !item.comprado })
      .eq("id", item.id)
      .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "");
    if (updateError) {
      setError(common("error"));
      return;
    }
    setShopping((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, comprado: !entry.comprado } : entry)),
    );
  }

  async function deleteExtra(item: NavidadCompraItem) {
    if (item.origen !== "extra") return;
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const { error: deleteError } = await supabase
      .from("navidad_compra")
      .delete()
      .eq("id", item.id)
      .eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    setStatus(t("savedShopping"));
    notifyDataChanged();
  }

  async function rebuildList() {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    const synced = await syncNavidadCompra(supabase, data.user.id);
    if (synced.error) {
      setError(missingNavidadTables(synced.error) ? t("missingTables") : common("error"));
      return;
    }
    setStatus(t("savedShopping"));
    notifyDataChanged();
  }

  async function exportExcel() {
    if (dishes.length === 0 && shopping.length === 0) {
      setError(t("exportEmpty"));
      return;
    }
    setExporting(true);
    setError("");
    try {
      await downloadNavidadExcel(dishes, shopping, {
        sheetShopping: t("sheetShopping"),
        sheetByDish: t("sheetByDish"),
        sheetDishes: t("sheetDishes"),
        product: t("excelProduct"),
        quantity: t("excelQuantity"),
        unit: t("excelUnit"),
        category: t("excelCategory"),
        purpose: t("excelPurpose"),
        bought: t("excelBought"),
        notes: t("excelNotes"),
        dish: t("excelDish"),
        type: t("excelType"),
        link: t("excelLink"),
        ingredient: t("excelIngredient"),
        servings: t("excelServings"),
        yes: t("excelYes"),
        no: t("excelNo"),
        categories: Object.fromEntries(CATEGORIES.map((category) => [category, categories(category)])),
        units: {
          g: units("g"),
          kg: units("kg"),
          ml: units("ml"),
          l: units("l"),
          ud: units("ud"),
        },
        dishTypes: {
          canape: t("types.canape"),
          plato: t("types.plato"),
          postre: t("types.postre"),
          bebida: t("types.bebida"),
          otro: t("types.otro"),
        },
      });
      setStatus(t("exported"));
    } catch {
      setError(common("error"));
    }
    setExporting(false);
  }

  const dishItems = shopping.filter((item) => item.origen === "plato");
  const extraItems = shopping.filter((item) => item.origen === "extra");

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              className={`${buttonPrimary} w-full sm:w-auto`}
              onClick={() => {
                setImportError("");
                setImportOpen(true);
              }}
            >
              <Link2 className="h-4 w-4" aria-hidden />
              {t("fromLink")}
            </button>
            <button type="button" className={`${buttonSecondary} w-full sm:w-auto`} onClick={openCreate}>
              {t("addDish")}
            </button>
            <button
              type="button"
              className={`${buttonSecondary} w-full sm:w-auto`}
              onClick={() => void exportExcel()}
              disabled={exporting}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
              {exporting ? t("exporting") : t("export")}
            </button>
          </div>
        }
      />
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <div className="mb-6 grid grid-cols-2 gap-2">
        <FilterChip active={tab === "dishes"} label={t("tabDishes")} onClick={() => setTab("dishes")} className="w-full" />
        <FilterChip
          active={tab === "shopping"}
          label={t("tabShopping")}
          onClick={() => setTab("shopping")}
          className="w-full"
        />
      </div>
      {loading ? <ListSkeleton label={common("loading")} /> : null}

      {!loading && tab === "dishes" ? (
        dishes.length === 0 ? (
          <EmptyState>{t("emptyDishes")}</EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {dishes.map((dish) => (
              <li key={dish.id} className={cardClass}>
                <p className={eyebrowClass}>{t(`types.${dish.tipo}`)}</p>
                <h2 className="mt-2 break-words font-display text-3xl font-bold leading-tight">{dish.nombre}</h2>
                <p className="mt-2 text-sm text-muted">
                  {t("servings")}: {dish.raciones}
                </p>
                {dish.enlace ? (
                  <a
                    href={dish.enlace}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-kcal"
                  >
                    <ExternalLink className="h-4 w-4" aria-hidden />
                    {t("openLink")}
                  </a>
                ) : null}
                {dish.notas ? <p className="mt-3 text-sm text-muted">{dish.notas}</p> : null}
                {dish.ingredientes.length > 0 ? (
                  <ul className="mt-3 space-y-1 text-sm">
                    {dish.ingredientes.map((ingredient) => (
                      <li key={ingredient.id}>
                        {ingredient.nombre} · {ingredient.cantidad} {units(ingredient.unidad)}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" className={`${buttonSecondary} w-full`} onClick={() => openEdit(dish)}>
                    {common("edit")}
                  </button>
                  <button type="button" className={`${buttonDanger} w-full`} onClick={() => void deleteDish(dish)}>
                    {common("delete")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {!loading && tab === "shopping" ? (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonSecondary} onClick={() => void rebuildList()}>
              {t("rebuild")}
            </button>
          </div>
          <form
            className={`${cardClass} grid gap-3 sm:grid-cols-2`}
            onSubmit={(event) => {
              event.preventDefault();
              void addExtra();
            }}
          >
            <Field label={t("extraName")}>
              <input className={inputClass} value={extraName} onChange={(event) => setExtraName(event.target.value)} />
            </Field>
            <Field label={t("extraPurpose")}>
              <input
                className={inputClass}
                value={extraPurpose}
                placeholder={t("extraPurposePlaceholder")}
                onChange={(event) => setExtraPurpose(event.target.value)}
              />
            </Field>
            <CategorySelect label={common("category")} value={extraCategory} onChange={setExtraCategory} />
            <Field label={t("quantity")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={extraAmount}
                onChange={(event) => setExtraAmount(event.target.value)}
              />
            </Field>
            <UnitSelect label={t("unit")} value={extraUnit} onChange={setExtraUnit} />
            <button type="submit" className={buttonPrimary}>
              {t("addExtra")}
            </button>
          </form>

          {shopping.length === 0 ? <EmptyState>{t("emptyShopping")}</EmptyState> : null}

          {dishItems.length > 0 ? (
            <section>
              <h2 className="mb-2">
                <SectionLabel>{t("fromDishes")}</SectionLabel>
              </h2>
              <ShoppingGroups
                items={dishItems}
                categories={categories}
                units={units}
                boughtLabel={t("bought")}
                pendingLabel={t("pending")}
                purposeLabel={t("purpose")}
                onToggle={toggleBought}
              />
            </section>
          ) : null}

          {extraItems.length > 0 ? (
            <section>
              <h2 className="mb-2">
                <SectionLabel>{t("extras")}</SectionLabel>
              </h2>
              <ShoppingGroups
                items={extraItems}
                categories={categories}
                units={units}
                boughtLabel={t("bought")}
                pendingLabel={t("pending")}
                purposeLabel={t("purpose")}
                onToggle={toggleBought}
                onDelete={deleteExtra}
                deleteLabel={common("delete")}
              />
            </section>
          ) : null}
        </div>
      ) : null}

      {importOpen ? (
        <Modal
          title={t("fromLinkTitle")}
          onClose={closeImport}
          footer={
            <button
              type="button"
              className={`${buttonPrimary} w-full`}
              onClick={() => void analyzeLink()}
              disabled={importing}
            >
              {t("analyzeLink")}
            </button>
          }
        >
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void analyzeLink();
            }}
          >
            <p className={mutedText}>{t("fromLinkHint")}</p>
            <Field label={t("link")}>
              <input
                className={inputClass}
                value={importUrl}
                placeholder={t("linkPlaceholder")}
                onChange={(event) => setImportUrl(event.target.value)}
                disabled={importing}
              />
            </Field>
            {importing ? <GeneratePulse label={t("analyzingLink")} /> : null}
            {importError ? <p className={errorText}>{importError}</p> : null}
          </form>
        </Modal>
      ) : null}

      {draft ? (
        <Modal
          title={
            editingId
              ? t("editDish")
              : imported
                ? batch && batch.length > 1
                  ? t("reviewDishes")
                  : t("reviewDish")
                : t("addDish")
          }
          onClose={() => {
            setBatch(null);
            setBatchIndex(0);
            setManualDraft(null);
            setEditingId(null);
            setImported(false);
          }}
          wide
          footer={
            imported && batch && batch.length > 1 ? (
              <div className="grid gap-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => setBatchIndex((index) => Math.max(0, index - 1))}
                    disabled={batchIndex === 0 || saving}
                  >
                    {t("previousDish")}
                  </button>
                  <button
                    type="button"
                    className={buttonSecondary}
                    onClick={() => setBatchIndex((index) => Math.min(batch.length - 1, index + 1))}
                    disabled={batchIndex === batch.length - 1 || saving}
                  >
                    {t("nextDish")}
                  </button>
                </div>
                <button type="button" className={buttonDanger} onClick={dropCurrentDish} disabled={saving}>
                  {t("removeDish")}
                </button>
                <button
                  type="button"
                  className={`${buttonPrimary} w-full`}
                  onClick={() => void saveImportedDishes()}
                  disabled={saving}
                >
                  {t("saveAll")}
                </button>
              </div>
            ) : (
              <button type="button" className={`${buttonPrimary} w-full`} onClick={() => void saveDish()} disabled={saving}>
                {common("save")}
              </button>
            )
          }
        >
          <div className="grid gap-3">
            {imported && batch && batch.length > 1 ? (
              <p className={mutedText}>{t("reviewProgress", { current: batchIndex + 1, total: batch.length })}</p>
            ) : null}
            <Field label={common("name")}>
              <input
                className={inputClass}
                value={draft.nombre}
                onChange={(event) => setDraft({ ...draft, nombre: event.target.value })}
              />
            </Field>
            <Field label={t("dishType")}>
              <select
                className={inputClass}
                value={draft.tipo}
                onChange={(event) => {
                  const value = event.target.value;
                  if (isDishType(value)) setDraft({ ...draft, tipo: value });
                }}
              >
                {DISH_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`types.${type}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("link")}>
              <input
                className={inputClass}
                value={draft.enlace}
                placeholder={t("linkPlaceholder")}
                onChange={(event) => setDraft({ ...draft, enlace: event.target.value })}
              />
            </Field>
            <Field label={t("servings")}>
              <input
                className={inputClass}
                inputMode="numeric"
                value={draft.raciones}
                onChange={(event) => setDraft({ ...draft, raciones: event.target.value })}
              />
            </Field>
            <Field label={common("notes")}>
              <textarea
                className={`${inputClass} h-24 py-3`}
                value={draft.notas}
                onChange={(event) => setDraft({ ...draft, notas: event.target.value })}
              />
            </Field>
            <div>
              <p className="mb-2 text-sm font-semibold">{t("ingredients")}</p>
              <div className="space-y-3">
                {draft.ingredientes.map((ingredient, index) => (
                  <div key={`ingredient-${index}`} className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-2">
                    <Field label={common("name")}>
                      <input
                        className={inputClass}
                        value={ingredient.nombre}
                        onChange={(event) => {
                          const ingredientes = draft.ingredientes.map((entry, entryIndex) =>
                            entryIndex === index ? { ...entry, nombre: event.target.value } : entry,
                          );
                          setDraft({ ...draft, ingredientes });
                        }}
                      />
                    </Field>
                    <CategorySelect
                      label={common("category")}
                      value={ingredient.categoria}
                      onChange={(categoria) => {
                        const ingredientes = draft.ingredientes.map((entry, entryIndex) =>
                          entryIndex === index ? { ...entry, categoria } : entry,
                        );
                        setDraft({ ...draft, ingredientes });
                      }}
                    />
                    <Field label={t("quantity")}>
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={ingredient.cantidad}
                        onChange={(event) => {
                          const ingredientes = draft.ingredientes.map((entry, entryIndex) =>
                            entryIndex === index ? { ...entry, cantidad: event.target.value } : entry,
                          );
                          setDraft({ ...draft, ingredientes });
                        }}
                      />
                    </Field>
                    <Field label={t("unit")}>
                      <select
                        className={inputClass}
                        value={ingredient.unidad}
                        onChange={(event) => {
                          const value = event.target.value;
                          if (!isUnit(value)) return;
                          const ingredientes = draft.ingredientes.map((entry, entryIndex) =>
                            entryIndex === index ? { ...entry, unidad: value } : entry,
                          );
                          setDraft({ ...draft, ingredientes });
                        }}
                      >
                        {(["g", "kg", "ml", "l", "ud"] as const).map((unit) => (
                          <option key={unit} value={unit}>
                            {units(unit)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {draft.ingredientes.length > 1 ? (
                      <button
                        type="button"
                        className={buttonDanger}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            ingredientes: draft.ingredientes.filter((_, entryIndex) => entryIndex !== index),
                          })
                        }
                      >
                        {common("delete")}
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
              <button
                type="button"
                className={`${buttonSecondary} mt-3`}
                onClick={() => setDraft({ ...draft, ingredientes: [...draft.ingredientes, blankIngredient()] })}
              >
                {t("addIngredient")}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function ShoppingGroups({
  items,
  categories,
  units,
  boughtLabel,
  pendingLabel,
  purposeLabel,
  deleteLabel,
  onToggle,
  onDelete,
}: {
  items: NavidadCompraItem[];
  categories: (key: Category) => string;
  units: (key: Unit) => string;
  boughtLabel: string;
  pendingLabel: string;
  purposeLabel: string;
  deleteLabel?: string;
  onToggle: (item: NavidadCompraItem) => Promise<void>;
  onDelete?: (item: NavidadCompraItem) => Promise<void>;
}) {
  return (
    <div className="space-y-6">
      {CATEGORIES.map((group) => {
        const groupItems = items.filter((item) => item.categoria === group);
        if (groupItems.length === 0) return null;
        return (
          <section key={group}>
            <h3 className="mb-2">
              <SectionLabel>{categories(group)}</SectionLabel>
            </h3>
            <ul className="space-y-2">
              {groupItems.map((item) => (
                <li key={item.id} className={`${cardClass} flex flex-col gap-3 sm:flex-row sm:items-center`}>
                  <label className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-5 w-5 accent-lime transition-transform duration-200"
                      checked={item.comprado}
                      aria-label={item.comprado ? boughtLabel : pendingLabel}
                      onChange={() => void onToggle(item)}
                    />
                    <span>
                      <span
                        className={`transition-colors duration-200 ${
                          item.comprado ? "text-muted line-through" : "font-semibold"
                        }`}
                      >
                        {item.nombre}
                      </span>
                      <span className="mt-1 block text-sm text-muted">
                        {item.cantidad} {units(item.unidad)}
                        {purposeForItem(item) ? ` · ${purposeLabel}: ${purposeForItem(item)}` : ""}
                      </span>
                    </span>
                  </label>
                  {onDelete && deleteLabel ? (
                    <button type="button" className={buttonDanger} onClick={() => void onDelete(item)}>
                      {deleteLabel}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
