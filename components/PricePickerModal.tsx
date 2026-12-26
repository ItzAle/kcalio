"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import {
  Field,
  FilterChip,
  Modal,
  buttonPrimary,
  buttonSecondary,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { formatEuro } from "@/lib/format";
import { asRecord, asString } from "@/lib/parse";
import { isProductSource, type NormalizedProduct } from "@/lib/supermarkets/types";
import type { ListaCompraItem } from "@/lib/types";

type PricePickerModalProps = {
  item: ListaCompraItem;
  onClose: () => void;
  onSelect: (product: {
    supermarket: string;
    productName: string;
    price: number;
    imageUrl: string | null;
  }) => Promise<void>;
};

function parseProduct(value: unknown): NormalizedProduct | null {
  const record = asRecord(value);
  if (!record) return null;
  const supermarket = asString(record.supermarket);
  const productName = asString(record.productName);
  const source = asString(record.source);
  const price = typeof record.price === "number" ? record.price : Number(record.price);
  if (!supermarket || !productName || !isProductSource(source) || !Number.isFinite(price) || price < 0) {
    return null;
  }
  const pricePerUnitRaw = record.pricePerUnit;
  const pricePerUnit =
    pricePerUnitRaw === null || pricePerUnitRaw === undefined ? null : Number(pricePerUnitRaw);
  const unit = asString(record.unit);
  const imageUrl = asString(record.imageUrl);
  const productUrl = asString(record.productUrl);
  return {
    supermarket,
    productName,
    price,
    pricePerUnit: pricePerUnit !== null && Number.isFinite(pricePerUnit) ? pricePerUnit : null,
    unit: unit || null,
    imageUrl: imageUrl || null,
    productUrl: productUrl || null,
    source,
  };
}

function parseProducts(value: unknown): NormalizedProduct[] {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.products)) return [];
  return record.products.flatMap((item) => {
    const product = parseProduct(item);
    return product ? [product] : [];
  });
}

const STORE_KEYS = [
  "mercadona",
  "carrefour",
  "carrefourexpress",
  "dia",
  "consum",
  "eroski",
  "elcorteingles",
  "ahorramas",
  "bm",
  "alcampo",
  "hiperdino",
  "openprices",
] as const;

type StoreKey = (typeof STORE_KEYS)[number];

function isStoreKey(value: string): value is StoreKey {
  return STORE_KEYS.some((key) => key === value);
}

function supermarketLabel(value: string, manualLabel: string, storeLabel?: (key: StoreKey) => string) {
  if (value === "manual") return manualLabel;
  if (!value) return "";
  if (storeLabel && isStoreKey(value)) {
    const translated = storeLabel(value).trim();
    if (translated) return translated;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function compareStorePrice(product: NormalizedProduct) {
  return product.pricePerUnit ?? product.price;
}

function groupBySupermarket(products: NormalizedProduct[]) {
  const groups = new Map<string, NormalizedProduct[]>();
  for (const product of products) {
    const list = groups.get(product.supermarket) ?? [];
    list.push(product);
    groups.set(product.supermarket, list);
  }
  return [...groups.entries()]
    .map(([supermarket, items]) => ({
      supermarket,
      items: [...items].sort((left, right) => {
        const delta = compareStorePrice(left) - compareStorePrice(right);
        if (delta !== 0) return delta;
        return left.price - right.price;
      }),
    }))
    .sort((left, right) => {
      if (left.supermarket === "mercadona" && right.supermarket !== "mercadona") return -1;
      if (right.supermarket === "mercadona" && left.supermarket !== "mercadona") return 1;
      const leftPrice = left.items[0] ? compareStorePrice(left.items[0]) : Number.POSITIVE_INFINITY;
      const rightPrice = right.items[0] ? compareStorePrice(right.items[0]) : Number.POSITIVE_INFINITY;
      if (leftPrice !== rightPrice) return leftPrice - rightPrice;
      return left.supermarket.localeCompare(right.supermarket);
    });
}

export function PricePickerModal({ item, onClose, onSelect }: PricePickerModalProps) {
  const t = useTranslations("shopping");
  const common = useTranslations("common");
  const locale = useLocale();
  const labelStore = (value: string) =>
    supermarketLabel(value, t("manualPrice"), (key) =>
      t.has(`stores.${key}`) ? t(`stores.${key}`) : "",
    );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [products, setProducts] = useState<NormalizedProduct[]>([]);
  const [searchedTerms, setSearchedTerms] = useState<string[]>([]);
  const [manualPrice, setManualPrice] = useState(
    item.precio_estimado !== null ? String(item.precio_estimado) : "",
  );
  const [storeFilter, setStoreFilter] = useState("all");
  const groups = useMemo(() => groupBySupermarket(products), [products]);
  const visibleGroups = storeFilter === "all" ? groups : groups.filter((group) => group.supermarket === storeFilter);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/supermarket-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: item.nombre }),
        });
        if (!response.ok) {
          if (!cancelled) setError(t("priceSearchError"));
          return;
        }
        const payload: unknown = await response.json();
        if (!cancelled) {
          setProducts(parseProducts(payload));
          const record = asRecord(payload);
          const terms = record && Array.isArray(record.searchedTerms) ? record.searchedTerms : [];
          setSearchedTerms(
            terms.flatMap((term) => {
              const value = asString(term);
              return value ? [value] : [];
            }),
          );
        }
      } catch {
        if (!cancelled) setError(t("priceSearchError"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [item.nombre, t]);

  async function choose(product: {
    supermarket: string;
    productName: string;
    price: number;
    imageUrl: string | null;
  }) {
    setSaving(true);
    setError("");
    try {
      await onSelect(product);
      onClose();
    } catch {
      setError(common("error"));
    } finally {
      setSaving(false);
    }
  }

  async function saveManual() {
    const amount = Number(manualPrice.replace(",", "."));
    if (!Number.isFinite(amount) || amount < 0) {
      setError(common("invalidNumber"));
      return;
    }
    await choose({
      supermarket: "manual",
      productName: item.nombre,
      price: amount,
      imageUrl: null,
    });
  }

  return (
    <Modal title={t("priceTitle", { name: item.nombre })} onClose={onClose} wide>
      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-live="polite">
          <p className={mutedText}>{t("priceLoading")}</p>
          <div className="h-20 animate-pulse rounded-2xl bg-background" />
          <div className="h-20 animate-pulse rounded-2xl bg-background" />
          <div className="h-20 animate-pulse rounded-2xl bg-background" />
        </div>
      ) : null}

      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}

      {!loading && products.length === 0 ? <p className={`mb-4 ${mutedText}`}>{t("priceEmpty")}</p> : null}

      {!loading && searchedTerms.length > 1 ? (
        <p className={`mb-4 ${mutedText}`}>{t("priceSearchedAs", { terms: searchedTerms.join(", ") })}</p>
      ) : null}

      {!loading && groups.length > 0 ? (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          <FilterChip
            active={storeFilter === "all"}
            label={t("priceAllStores")}
            onClick={() => setStoreFilter("all")}
          />
          {groups.map((group) => (
            <FilterChip
              key={group.supermarket}
              active={storeFilter === group.supermarket}
              label={labelStore(group.supermarket)}
              onClick={() => setStoreFilter(group.supermarket)}
            />
          ))}
        </div>
      ) : null}

      {!loading && visibleGroups.length > 0 ? (
        <div className="mb-6 space-y-5">
          {visibleGroups.map((group) => (
            <section key={group.supermarket}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="font-display text-2xl font-bold leading-none">
                  {labelStore(group.supermarket)}
                </h3>
                <p className="text-xs font-semibold text-muted">
                  {t("priceStoreCount", { count: group.items.length })}
                </p>
              </div>
              <ul className="space-y-2">
                {group.items.map((product) => (
                  <li key={`${product.source}-${product.supermarket}-${product.productName}-${product.price}`}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-background p-3 text-left transition hover:border-lime active:scale-[0.99] disabled:opacity-50"
                      disabled={saving}
                      onClick={() =>
                        void choose({
                          supermarket: product.supermarket,
                          productName: product.productName,
                          price: product.price,
                          imageUrl: product.imageUrl,
                        })
                      }
                    >
                      {product.imageUrl ? (
                        <img src={product.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-surface text-xs font-semibold text-muted">
                          {labelStore(product.supermarket).slice(0, 2)}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-semibold">{product.productName}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-display text-2xl font-bold leading-none text-kcal">
                          {formatEuro(product.price, locale)}
                        </span>
                        {product.pricePerUnit !== null ? (
                          <span className="mt-1 block text-xs font-semibold text-muted">
                            {t("pricePerUnit", {
                              price: formatEuro(product.pricePerUnit, locale),
                              unit: product.unit || t("unitFallback"),
                            })}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : null}

      {!loading ? (
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void saveManual();
          }}
        >
          <Field label={t("manualPrice")}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={manualPrice}
              onChange={(event) => setManualPrice(event.target.value)}
              placeholder={t("manualPricePlaceholder")}
            />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" className={buttonPrimary} disabled={saving}>
              {t("saveManualPrice")}
            </button>
            <button type="button" className={buttonSecondary} onClick={onClose}>
              {common("cancel")}
            </button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}

export { supermarketLabel };
