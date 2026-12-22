"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  CategorySelect,
  EmptyState,
  Field,
  PageHeader,
  SectionLabel,
  Status,
  UnitSelect,
  buttonDanger,
  buttonPrimary,
  cardClass,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { parseLista } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, type Category, type ListaCompraItem, type Unit } from "@/lib/types";

export function CompraView() {
  const t = useTranslations("shopping");
  const common = useTranslations("common");
  const categories = useTranslations("categories");
  const units = useTranslations("units");
  const [items, setItems] = useState<ListaCompraItem[]>([]);
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<Category>("otros");
  const [cantidad, setCantidad] = useState("1");
  const [unidad, setUnidad] = useState<Unit>("ud");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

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
    setItems(parseLista(data));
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

  async function addItem() {
    const amount = Number(cantidad.replace(",", "."));
    if (!nombre.trim()) {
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
    const { error: insertError } = await supabase.from("lista_compra").insert({
      user_id: data.user.id,
      producto_id: null,
      nombre_custom: nombre.trim(),
      categoria,
      cantidad: amount,
      unidad,
      comprado: false,
      notas: null,
    });
    if (insertError) {
      setError(common("error"));
      return;
    }
    setNombre("");
    setCantidad("1");
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function toggle(item: ListaCompraItem) {
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("lista_compra")
      .update({ comprado: !item.comprado })
      .eq("id", item.id);
    if (updateError) {
      setError(common("error"));
      return;
    }
    setItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, comprado: !entry.comprado } : entry)),
    );
  }

  async function updateAmount(item: ListaCompraItem, nextCantidad: string, nextUnidad: Unit) {
    const amount = Number(nextCantidad.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(common("invalidNumber"));
      return;
    }
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("lista_compra")
      .update({ cantidad: amount, unidad: nextUnidad })
      .eq("id", item.id);
    if (updateError) {
      setError(common("error"));
      return;
    }
    setItems((current) =>
      current.map((entry) =>
        entry.id === item.id ? { ...entry, cantidad: amount, unidad: nextUnidad } : entry,
      ),
    );
    setError("");
    setStatus(t("saved"));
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

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <button type="button" className={buttonDanger} onClick={clearBought}>
            {t("clearBought")}
          </button>
        }
      />
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <form
        className={`${cardClass} mb-6 grid gap-3 sm:grid-cols-2`}
        onSubmit={(event) => {
          event.preventDefault();
          void addItem();
        }}
      >
        <Field label={t("customName")}>
          <input className={inputClass} value={nombre} onChange={(event) => setNombre(event.target.value)} />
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
        <button type="submit" className={buttonPrimary}>
          {t("addItem")}
        </button>
      </form>
      {loading ? <p className={mutedText}>{common("loading")}</p> : null}
      {!loading && items.length === 0 ? <EmptyState>{t("empty")}</EmptyState> : null}
      <div className="space-y-6">
        {CATEGORIES.map((group) => {
          const groupItems = items.filter((item) => item.categoria === group);
          if (groupItems.length === 0) return null;
          return (
            <section key={group}>
              <h2 className="mb-2">
                <SectionLabel>{categories(group)}</SectionLabel>
              </h2>
              <ul className="space-y-2">
                {groupItems.map((item) => (
                  <li
                    key={item.id}
                    className={`${cardClass} flex flex-col gap-3 sm:flex-row sm:items-center`}
                  >
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-lime"
                        checked={item.comprado}
                        aria-label={item.comprado ? t("bought") : t("pending")}
                        onChange={() => toggle(item)}
                      />
                      <span className={item.comprado ? "text-muted line-through" : "font-semibold"}>
                        {item.nombre}
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        className={`${inputClass} w-24`}
                        inputMode="decimal"
                        defaultValue={item.cantidad}
                        aria-label={t("quantity")}
                        key={`${item.id}-${item.cantidad}`}
                        onBlur={(event) => updateAmount(item, event.target.value, item.unidad)}
                      />
                      <select
                        className={`${inputClass} w-24`}
                        value={item.unidad}
                        aria-label={t("unit")}
                        onChange={(event) => updateAmount(item, String(item.cantidad), event.target.value as Unit)}
                      >
                        {(["g", "kg", "ml", "l", "ud"] as const).map((unit) => (
                          <option key={unit} value={unit}>
                            {units(unit)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
