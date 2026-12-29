"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  CategorySelect,
  EmptyState,
  Field,
  MacroLine,
  CardGridSkeleton,
  Modal,
  PageHeader,
  Status,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  eyebrowClass,
  inputClass,
} from "@/components/ui";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { parseProductos } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, type Category, type Producto } from "@/lib/types";

type Draft = {
  nombre: string;
  categoria: Category;
  kcal_100g: string;
  proteinas_100g: string;
  hidratos_100g: string;
  grasas_100g: string;
  notas: string;
};

const emptyDraft = (): Draft => ({
  nombre: "",
  categoria: "otros",
  kcal_100g: "",
  proteinas_100g: "",
  hidratos_100g: "",
  grasas_100g: "",
  notas: "",
});

function readNonNegative(value: string) {
  const numeric = Number(value.replace(",", "."));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

export function CatalogoView() {
  const t = useTranslations("catalog");
  const common = useTranslations("common");
  const categories = useTranslations("categories");
  const [items, setItems] = useState<Producto[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error: loadError } = await supabase.from("productos").select("*").order("nombre");
    if (loadError) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    setItems(parseProductos(data));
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

  const visible = items.filter((item) => {
    const matchesQuery = item.nombre.toLowerCase().includes(query.trim().toLowerCase());
    const matchesCategory = category === "all" || item.categoria === category;
    return matchesQuery && matchesCategory;
  });

  function openCreate() {
    setEditingId(null);
    setDraft(emptyDraft());
    setError("");
  }

  function openEdit(item: Producto) {
    setEditingId(item.id);
    setDraft({
      nombre: item.nombre,
      categoria: item.categoria,
      kcal_100g: String(item.kcal_100g),
      proteinas_100g: String(item.proteinas_100g),
      hidratos_100g: String(item.hidratos_100g),
      grasas_100g: String(item.grasas_100g),
      notas: item.notas ?? "",
    });
    setError("");
  }

  async function save() {
    if (!draft) return;
    const kcal = readNonNegative(draft.kcal_100g);
    const proteinas = readNonNegative(draft.proteinas_100g);
    const hidratos = readNonNegative(draft.hidratos_100g);
    const grasas = readNonNegative(draft.grasas_100g);
    if (!draft.nombre.trim() || kcal === null || proteinas === null || hidratos === null || grasas === null) {
      setError(!draft.nombre.trim() ? common("required") : common("invalidNumber"));
      return;
    }
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const payload = {
      nombre: draft.nombre.trim().slice(0, 120),
      categoria: draft.categoria,
      kcal_100g: kcal,
      proteinas_100g: proteinas,
      hidratos_100g: hidratos,
      grasas_100g: grasas,
      notas: draft.notas.trim() || null,
    };
    const result = editingId
      ? await supabase.from("productos").update(payload).eq("id", editingId).eq("user_id", userData.user.id)
      : await supabase.from("productos").insert({ ...payload, user_id: userData.user.id });
    if (result.error) {
      setError(common("error"));
      return;
    }
    setDraft(null);
    setStatus(t("saved"));
    notifyDataChanged();
  }

  async function remove(id: string) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase.from("productos").delete().eq("id", id).eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    setStatus(t("deleted"));
    notifyDataChanged();
  }

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <button type="button" className={`${buttonPrimary} w-full sm:w-auto`} onClick={openCreate}>
            {t("addFood")}
          </button>
        }
      />
      <Status>{status}</Status>
      {error && !draft ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_16rem]">
        <input
          className={inputClass}
          value={query}
          placeholder={t("searchPlaceholder")}
          aria-label={common("search")}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          className={inputClass}
          value={category}
          aria-label={common("category")}
          onChange={(event) => setCategory(event.target.value as Category | "all")}
        >
          <option value="all">{common("all")}</option>
          {CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {categories(item)}
            </option>
          ))}
        </select>
      </div>
      {loading ? <CardGridSkeleton count={4} cols={2} label={common("loading")} /> : null}
      {!loading && visible.length === 0 ? <EmptyState>{t("noResults")}</EmptyState> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map((item) => (
          <article key={item.id} className={cardClass}>
            <p className={eyebrowClass}>{categories(item.categoria)}</p>
            <h2 className="mt-2 break-words font-display text-3xl font-bold leading-tight">{item.nombre}</h2>
            {item.notas ? <p className="mt-2 text-sm text-muted">{item.notas}</p> : null}
            <div className="mt-3">
              <MacroLine
                per100
                kcal={item.kcal_100g}
                proteinas={item.proteinas_100g}
                hidratos={item.hidratos_100g}
                grasas={item.grasas_100g}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={buttonSecondary} onClick={() => openEdit(item)}>
                {common("edit")}
              </button>
              <button type="button" className={buttonDanger} onClick={() => remove(item.id)}>
                {common("delete")}
              </button>
            </div>
          </article>
        ))}
      </div>
      {draft ? (
        <Modal title={editingId ? t("editFood") : t("addFood")} onClose={() => setDraft(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={common("name")}>
              <input
                className={inputClass}
                value={draft.nombre}
                maxLength={120}
                onChange={(event) => setDraft({ ...draft, nombre: event.target.value })}
              />
            </Field>
            <CategorySelect
              label={common("category")}
              value={draft.categoria}
              onChange={(categoria) => setDraft({ ...draft, categoria })}
            />
            <Field label={common("kcalPer100")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.kcal_100g}
                onChange={(event) => setDraft({ ...draft, kcal_100g: event.target.value })}
              />
            </Field>
            <Field label={common("proteinPer100")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.proteinas_100g}
                onChange={(event) => setDraft({ ...draft, proteinas_100g: event.target.value })}
              />
            </Field>
            <Field label={common("carbsPer100")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.hidratos_100g}
                onChange={(event) => setDraft({ ...draft, hidratos_100g: event.target.value })}
              />
            </Field>
            <Field label={common("fatPer100")}>
              <input
                className={inputClass}
                inputMode="decimal"
                value={draft.grasas_100g}
                onChange={(event) => setDraft({ ...draft, grasas_100g: event.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label={common("notes")}>
                <input
                  className={inputClass}
                  value={draft.notas}
                  onChange={(event) => setDraft({ ...draft, notas: event.target.value })}
                />
              </Field>
            </div>
          </div>
          {error ? <p className={`mt-3 ${errorText}`}>{error}</p> : null}
          <div className="mt-4 flex gap-2">
            <button type="button" className={buttonPrimary} onClick={save}>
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
