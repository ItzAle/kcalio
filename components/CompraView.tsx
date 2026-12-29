"use client";

import { Check, Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PricePickerModal, supermarketLabel } from "@/components/PricePickerModal";
import {
  CategorySelect,
  EmptyState,
  Field,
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
  inputClass,
} from "@/components/ui";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { formatEuro, formatNumber } from "@/lib/format";
import { parseLista } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { NAME_MAX } from "@/lib/limits";
import { CATEGORIES, UNITS, type Category, type ListaCompraItem, type Unit } from "@/lib/types";

function formatAmount(value: number, locale: string) {
  return formatNumber(value, locale, Number.isInteger(value) ? 0 : 1);
}

function matchesQuery(item: ListaCompraItem, query: string, locale: string) {
  if (!query) return true;
  return item.nombre.toLocaleLowerCase(locale).includes(query);
}

export function CompraView() {
  const t = useTranslations("shopping");
  const common = useTranslations("common");
  const categories = useTranslations("categories");
  const units = useTranslations("units");
  const locale = useLocale();
  const [items, setItems] = useState<ListaCompraItem[]>([]);
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<Category>("otros");
  const [cantidad, setCantidad] = useState("1");
  const [unidad, setUnidad] = useState<Unit>("ud");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState("");
  const [draftUnit, setDraftUnit] = useState<Unit>("ud");
  const [priceItem, setPriceItem] = useState<ListaCompraItem | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [poppedId, setPoppedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("lista_compra")
      .select("*, productos(nombre)")
      .order("created_at");
    if (loadError) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    const parsed = parseLista(data);
    setItems(parsed);
    const ids = new Set(parsed.map((item) => item.id));
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
    if (parsed.length === 0) {
      setSelecting(false);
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
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, onUpdate);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [load]);

  const pendingCount = items.filter((item) => !item.comprado).length;
  const boughtCount = items.filter((item) => item.comprado).length;
  const progress = items.length === 0 ? 0 : boughtCount / items.length;
  const pricedItems = items.filter((item) => item.precio_estimado !== null);
  const estimatedTotal = pricedItems.reduce((sum, item) => sum + (item.precio_estimado ?? 0), 0);
  const estimatedByStore = pricedItems.reduce<Record<string, number>>((groups, item) => {
    const key = item.supermercado_elegido || "manual";
    groups[key] = (groups[key] ?? 0) + (item.precio_estimado ?? 0);
    return groups;
  }, {});
  const normalizedQuery = query.trim().toLocaleLowerCase(locale);

  const visibleItems = useMemo(
    () => items.filter((item) => matchesQuery(item, normalizedQuery, locale)),
    [items, locale, normalizedQuery],
  );
  const visiblePending = visibleItems.filter((item) => !item.comprado);
  const visibleBought = visibleItems.filter((item) => item.comprado);
  const visibleSelectableIds = [...visiblePending, ...visibleBought].map((item) => item.id);
  const selectedCount = items.filter((item) => selectedIds.has(item.id)).length;
  const allVisibleSelected =
    visibleSelectableIds.length > 0 && visibleSelectableIds.every((id) => selectedIds.has(id));
  const noVisible = visiblePending.length === 0 && visibleBought.length === 0;

  async function addItem() {
    if (submitting) return;
    const amount = Number(cantidad.replace(",", "."));
    const customName = nombre.trim().slice(0, NAME_MAX);
    if (!customName) {
      setError(common("required"));
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(common("invalidNumber"));
      return;
    }
    setSubmitting(true);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setSubmitting(false);
      setError(common("error"));
      return;
    }
    const existing = items.find(
      (item) => !item.comprado && item.nombre.trim().toLowerCase() === customName.toLowerCase(),
    );
    if (existing) {
      const { error: bumpError } = await supabase.rpc("incrementar_cantidad_lista", {
        p_id: existing.id,
        p_delta: amount,
      });
      setSubmitting(false);
      if (bumpError) {
        setError(common("error"));
        return;
      }
      setNombre("");
      setCantidad("1");
      setAdding(false);
      setStatus(t("saved"));
      notifyDataChanged();
      return;
    }
    const { error: insertError } = await supabase.from("lista_compra").insert({
      user_id: data.user.id,
      producto_id: null,
      nombre_custom: customName,
      categoria,
      cantidad: amount,
      unidad,
      comprado: false,
      notas: null,
    });
    setSubmitting(false);
    if (insertError) {
      setError(common("error"));
      return;
    }
    setNombre("");
    setCantidad("1");
    setAdding(false);
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function toggle(item: ListaCompraItem) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: updateError } = await supabase
      .from("lista_compra")
      .update({ comprado: !item.comprado })
      .eq("id", item.id)
      .eq("user_id", data.user.id);
    if (updateError) {
      setError(common("error"));
      return;
    }
    const nextBought = !item.comprado;
    setItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, comprado: nextBought } : entry)),
    );
    setPoppedId(nextBought ? item.id : null);
    setEditingId((current) => (current === item.id ? null : current));
  }

  async function saveAmount(item: ListaCompraItem) {
    const amount = Number(draftQty.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(common("invalidNumber"));
      return;
    }
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: updateError } = await supabase
      .from("lista_compra")
      .update({ cantidad: amount, unidad: draftUnit })
      .eq("id", item.id)
      .eq("user_id", data.user.id);
    if (updateError) {
      setError(common("error"));
      return;
    }
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, cantidad: amount, unidad: draftUnit } : entry,
      ),
    );
    setEditingId(null);
    setError("");
    setStatus(t("saved"));
  }

  async function removeItem(item: ListaCompraItem) {
    if (!window.confirm(t("removeConfirm"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase
      .from("lista_compra")
      .delete()
      .eq("id", item.id)
      .eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    setItems((current) => current.filter((entry) => entry.id !== item.id));
    setEditingId((current) => (current === item.id ? null : current));
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function clearBought() {
    if (!window.confirm(t("clearConfirm"))) return;
    const supabase = createClient();
    const { error: deleteError } = await supabase.from("lista_compra").delete().eq("comprado", true);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    setStatus(t("saved"));
    notifyDataChanged();
  }

  function startSelecting() {
    setSelecting(true);
    setSelectedIds(new Set());
    setEditingId(null);
    setPriceItem(null);
    setAdding(false);
  }

  function cancelSelecting() {
    setSelecting(false);
    setSelectedIds(new Set());
  }

  function toggleSelect(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        for (const id of visibleSelectableIds) next.delete(id);
      } else {
        for (const id of visibleSelectableIds) next.add(id);
      }
      return next;
    });
  }

  async function deleteByIds(ids: string[]) {
    if (ids.length === 0) return;
    const supabase = createClient();
    const { error: deleteError } = await supabase.from("lista_compra").delete().in("id", ids);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    const removed = new Set(ids);
    setItems((current) => current.filter((entry) => !removed.has(entry.id)));
    setSelectedIds(new Set());
    setSelecting(false);
    setEditingId(null);
    setPriceItem(null);
    setError("");
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function removeSelected() {
    if (selectedCount === 0) return;
    if (!window.confirm(t("deleteSelectedConfirm", { count: selectedCount }))) return;
    await deleteByIds([...selectedIds]);
  }

  async function clearAll() {
    if (items.length === 0) return;
    if (!window.confirm(t("deleteAllConfirm"))) return;
    await deleteByIds(items.map((item) => item.id));
  }

  function openEdit(item: ListaCompraItem) {
    setEditingId(item.id);
    setDraftQty(String(item.cantidad));
    setDraftUnit(item.unidad);
  }

  function schemaError(message: string) {
    const lower = message.toLowerCase();
    return (
      lower.includes("supermercado_elegido") ||
      lower.includes("producto_elegido") ||
      lower.includes("precio_estimado") ||
      lower.includes("imagen_producto") ||
      lower.includes("schema") ||
      lower.includes("column")
    );
  }

  async function savePrice(
    item: ListaCompraItem,
    product: { supermarket: string; productName: string; price: number; imageUrl: string | null },
  ) {
    const response = await fetch("/api/select-price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: item.id,
        supermarket: product.supermarket,
        productName: product.productName,
        query: item.nombre,
        price: product.supermarket === "manual" ? product.price : undefined,
      }),
    });
    const payload: unknown = await response.json().catch(() => null);
    const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    if (!response.ok || !record) {
      const code = typeof record?.error === "string" ? record.error : "";
      setError(code === "schema" ? t("schemaPrices") : common("error"));
      throw new Error(code || "save");
    }
    const price = typeof record.price === "number" ? record.price : Number(record.price);
    const supermarket = typeof record.supermarket === "string" ? record.supermarket : product.supermarket;
    const productName = typeof record.productName === "string" ? record.productName : product.productName;
    const imageUrl = typeof record.imageUrl === "string" ? record.imageUrl : null;
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              supermercado_elegido: supermarket,
              producto_elegido: productName,
              precio_estimado: Number.isFinite(price) ? price : product.price,
              imagen_producto: imageUrl,
            }
          : entry,
      ),
    );
    setStatus(t("saved"));
  }

  async function clearPrice(item: ListaCompraItem) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: updateError } = await supabase
      .from("lista_compra")
      .update({
        supermercado_elegido: null,
        producto_elegido: null,
        precio_estimado: null,
        imagen_producto: null,
      })
      .eq("id", item.id)
      .eq("user_id", data.user.id);
    if (updateError) {
      setError(schemaError(updateError.message) ? t("schemaPrices") : common("error"));
      return;
    }
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id
          ? {
              ...entry,
              supermercado_elegido: null,
              producto_elegido: null,
              precio_estimado: null,
              imagen_producto: null,
            }
          : entry,
      ),
    );
    setStatus(t("saved"));
  }

  function renderRow(item: ListaCompraItem) {
    const editing = editingId === item.id;
    const selected = selectedIds.has(item.id);
    const details = (
      <div className="min-w-0 flex-1">
        <p
          className={`break-words transition-colors duration-200 ${
            item.comprado ? "text-muted line-through" : "font-semibold"
          }`}
        >
          {item.nombre}
        </p>
        {editing && !selecting ? null : (
          <p className="mt-1 font-display text-2xl font-bold leading-none text-kcal">
            {formatAmount(item.cantidad, locale)}
            <span className="ml-1 text-sm font-semibold text-muted">{units(item.unidad)}</span>
          </p>
        )}
        {item.precio_estimado !== null ? (
          <div className="mt-2 flex items-start gap-2">
            <span className="block h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-background">
              {item.imagen_producto ? (
                <img src={item.imagen_producto} alt="" className="h-10 w-10 object-cover" />
              ) : null}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{formatEuro(item.precio_estimado, locale)}</p>
              <p className="break-words text-xs text-muted">
                {t("chosenProduct", {
                  product: item.producto_elegido || item.nombre,
                  supermarket: supermarketLabel(
                    item.supermercado_elegido || "manual",
                    t("manualPrice"),
                    (key) => (t.has(`stores.${key}`) ? t(`stores.${key}`) : ""),
                  ),
                })}
              </p>
              {selecting ? null : (
                <button
                  type="button"
                  className="mt-1 text-xs font-semibold text-muted underline-offset-2 hover:underline"
                  onClick={() => void clearPrice(item)}
                >
                  {t("clearPrice")}
                </button>
              )}
            </div>
          </div>
        ) : null}
      </div>
    );

    return (
      <li
        key={item.id}
        className={`${cardClass} flex flex-col gap-3 ${selecting && selected ? "border-lime" : ""}`}
      >
        {selecting ? (
          <label className="flex cursor-pointer items-start gap-3">
            <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-line bg-background">
              <input
                type="checkbox"
                className="h-5 w-5 accent-lime"
                checked={selected}
                aria-label={t("selectItem", { name: item.nombre })}
                onChange={() => toggleSelect(item.id)}
              />
            </span>
            {details}
          </label>
        ) : (
          <div className="flex items-start gap-3">
            <button
              type="button"
              className={`mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border transition duration-200 active:scale-[0.98] ${
                item.comprado
                  ? `${poppedId === item.id ? "check-pop " : ""}border-lime bg-lime text-lime-ink`
                  : "border-line bg-background text-transparent"
              }`}
              aria-pressed={item.comprado}
              aria-label={item.comprado ? t("unmarkBought") : t("markBought")}
              onClick={() => void toggle(item)}
            >
              <Check className="h-5 w-5 transition-opacity duration-200" aria-hidden />
            </button>
            {details}
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-background text-ink transition active:scale-[0.98]"
                aria-label={t("seePrices")}
                onClick={() => setPriceItem(item)}
              >
                <Tag className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-background text-ink transition active:scale-[0.98]"
                aria-label={t("editAmount")}
                onClick={() => (editing ? setEditingId(null) : openEdit(item))}
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-background text-danger transition active:scale-[0.98]"
                aria-label={t("removeItem")}
                onClick={() => void removeItem(item)}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        )}
        {editing && !selecting ? (
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              void saveAmount(item);
            }}
          >
            <Field label={t("quantity")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={draftQty}
                onChange={(event) => setDraftQty(event.target.value)}
              />
            </Field>
            <Field label={t("unit")}>
              <select
                className={inputClass}
                value={draftUnit}
                onChange={(event) => setDraftUnit(event.target.value as Unit)}
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {units(unit)}
                  </option>
                ))}
              </select>
            </Field>
            <button type="submit" className={`${buttonPrimary} sm:self-end`}>
              {t("doneEdit")}
            </button>
          </form>
        ) : null}
      </li>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}

      {loading ? <ListSkeleton label={common("loading")} /> : null}

      {!loading && items.length === 0 ? <EmptyState>{t("empty")}</EmptyState> : null}

      {!loading && items.length > 0 ? (
        <section className={`${cardClass} mb-4`}>
          <p className="text-sm font-semibold text-muted">
            {t("progress", { pending: pendingCount, bought: boughtCount })}
          </p>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-background"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={items.length}
            aria-valuenow={boughtCount}
            aria-label={t("progress", { pending: pendingCount, bought: boughtCount })}
          >
            <span
              className="block h-full rounded-full bg-lime transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          {pendingCount === 0 ? <p className="mt-3 text-sm font-semibold text-kcal">{t("allBought")}</p> : null}
          <p className="mt-3 text-sm text-muted">{t("hintCheck")}</p>
          <p className="mt-1 text-sm text-muted">{t("hintClear")}</p>
        </section>
      ) : null}

      {!loading ? (
        <div className="mb-4 flex flex-col gap-3">
          {items.length > 0 ? (
            <>
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  className={`${inputClass} pl-10`}
                  value={query}
                  placeholder={t("searchPlaceholder")}
                  aria-label={t("searchPlaceholder")}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              {selecting ? (
                <div className={`${cardClass} flex flex-col gap-2`}>
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <button
                      type="button"
                      className={`${buttonSecondary} w-full sm:w-auto`}
                      disabled={visibleSelectableIds.length === 0}
                      onClick={selectAllVisible}
                    >
                      {allVisibleSelected ? t("deselectAll") : t("selectAll")}
                    </button>
                    <button
                      type="button"
                      className={`${buttonPrimary} w-full sm:w-auto`}
                      disabled={selectedCount === 0}
                      onClick={() => void removeSelected()}
                    >
                      {t("deleteSelected", { count: selectedCount })}
                    </button>
                    <button
                      type="button"
                      className={`${buttonDanger} w-full sm:w-auto`}
                      onClick={() => void clearAll()}
                    >
                      {t("deleteAll")}
                    </button>
                    <button
                      type="button"
                      className={`${buttonSecondary} w-full sm:w-auto`}
                      onClick={cancelSelecting}
                    >
                      {common("cancel")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={`${buttonSecondary} w-full sm:w-auto sm:self-start`}
                  onClick={startSelecting}
                >
                  {t("selectItems")}
                </button>
              )}
            </>
          ) : null}
          {selecting ? null : (
            <button
              type="button"
              className={`${adding ? buttonSecondary : buttonPrimary} w-full sm:w-auto sm:self-start`}
              onClick={() => setAdding((current) => !current)}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {adding ? t("hideAdd") : t("showAdd")}
            </button>
          )}
        </div>
      ) : null}

      {adding && !selecting ? (
        <form
          className={`${cardClass} mb-6 grid gap-3 sm:grid-cols-2`}
          onSubmit={(event) => {
            event.preventDefault();
            void addItem();
          }}
        >
          <Field label={t("customName")}>
            <input
              className={inputClass}
              value={nombre}
              maxLength={NAME_MAX}
              onChange={(event) => setNombre(event.target.value)}
            />
          </Field>
          <CategorySelect label={common("category")} value={categoria} onChange={setCategoria} />
          <Field label={t("quantity")}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={cantidad}
              onChange={(event) => setCantidad(event.target.value)}
            />
          </Field>
          <UnitSelect label={t("unit")} value={unidad} onChange={setUnidad} />
          <button type="submit" className={buttonPrimary} disabled={submitting} aria-busy={submitting}>
            {t("addItem")}
          </button>
        </form>
      ) : null}

      {!loading && items.length > 0 && noVisible ? <EmptyState>{t("noMatch")}</EmptyState> : null}

      {!loading && visiblePending.length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-3">
            <SectionLabel>{t("toBuy")}</SectionLabel>
          </h2>
          <div className="space-y-6">
            {CATEGORIES.map((group) => {
              const groupItems = visiblePending.filter((item) => item.categoria === group);
              if (groupItems.length === 0) return null;
              return (
                <section key={group}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <h3>
                      <SectionLabel>{categories(group)}</SectionLabel>
                    </h3>
                    <span className="text-xs font-semibold text-muted">{formatNumber(groupItems.length, locale)}</span>
                  </div>
                  <ul className="space-y-2">{groupItems.map(renderRow)}</ul>
                </section>
              );
            })}
          </div>
        </section>
      ) : null}

      {!loading && visibleBought.length > 0 ? (
        <section>
          <h2 className="mb-3">
            <SectionLabel>{t("inCart")}</SectionLabel>
          </h2>
          <ul className="space-y-2">{visibleBought.map(renderRow)}</ul>
        </section>
      ) : null}

      {!loading && (pricedItems.length > 0 || (boughtCount > 0 && !selecting)) ? (
        <section className={`${pricedItems.length > 0 ? cardClass : ""} mt-8`}>
          {pricedItems.length > 0 ? (
            <>
              <p className="text-sm font-semibold text-muted">{t("estimatedTotal")}</p>
              <p className="mt-1 font-display text-4xl font-bold leading-none text-kcal">
                {formatEuro(estimatedTotal, locale)}
              </p>
              <p className="mt-2 text-sm font-semibold text-muted">
                {t("estimatedCount", { count: pricedItems.length })}
              </p>
              <ul className="mt-3 space-y-1">
                {Object.entries(estimatedByStore).map(([store, amount]) => (
                  <li key={store} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold">
                      {supermarketLabel(store, t("manualPrice"), (key) =>
                        t.has(`stores.${key}`) ? t(`stores.${key}`) : "",
                      )}
                    </span>
                    <span>{formatEuro(amount, locale)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {boughtCount > 0 && !selecting ? (
            <button
              type="button"
              className={`${buttonPrimary} ${pricedItems.length > 0 ? "mt-4" : ""} w-full`}
              onClick={() => void clearBought()}
            >
              {t("clearBought")}
            </button>
          ) : null}
        </section>
      ) : null}

      {priceItem ? (
        <PricePickerModal
          item={priceItem}
          onClose={() => setPriceItem(null)}
          onSelect={(product) => savePrice(priceItem, product)}
        />
      ) : null}
    </div>
  );
}
