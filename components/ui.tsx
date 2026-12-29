"use client";

import { Apple, ChevronRight, Coffee, Cookie, Moon, Utensils, X, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CLOSE_PAGE_MODALS_EVENT } from "@/lib/events";
import { formatNumber } from "@/lib/format";
import { motionDuration } from "@/lib/presence";
import {
  CATEGORIES,
  COOK_METHODS,
  MEAL_TYPES,
  UNITS,
  toggleCookMethod,
  type Category,
  type CookMethod,
  type MealType,
  type Unit,
} from "@/lib/types";

export const inputClass =
  "h-12 w-full min-w-0 rounded-2xl border border-line bg-background px-3 text-base text-ink outline-none transition focus:border-lime focus:ring-2 focus:ring-lime/40";

export const buttonPrimary =
  "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-2xl bg-lime px-4 py-2.5 text-center text-base font-semibold leading-tight text-lime-ink shadow-card transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

export const buttonSecondary =
  "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 py-2.5 text-center text-base font-semibold leading-tight text-ink transition hover:border-lime active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

export const buttonDanger =
  "inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-center text-base font-semibold leading-tight text-danger transition hover:bg-surface active:scale-[0.98]";

export const cardClass = "rounded-2xl border border-line bg-surface p-4 shadow-card";

export const eyebrowClass = "text-xs font-semibold uppercase tracking-[0.16em] text-lime";

export const mutedText = "text-base text-muted";

export const errorText = "text-sm font-medium text-danger";

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5 text-base">
      <span className="text-sm font-semibold text-ink">{label}</span>
      {children}
    </label>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex min-w-0 flex-col gap-4">
      <div className="min-w-0">
        <h1 className="break-words font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl sm:leading-none">
          {title}
        </h1>
        {subtitle ? <p className="mt-2 max-w-xl text-base text-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="min-w-0 w-full">{action}</div> : null}
    </div>
  );
}

export function Status({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="mb-4 text-sm font-semibold text-kcal">{children}</p>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-4 py-8 text-center">
      <p className="text-base text-muted">{children}</p>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`block animate-pulse rounded-2xl bg-line/70 ${className}`} />;
}

export function ListSkeleton({
  rows = 4,
  columns = false,
  label,
}: {
  rows?: number;
  columns?: boolean;
  label?: string;
}) {
  return (
    <div aria-busy="true" aria-live="polite">
      {label ? <span className="sr-only">{label}</span> : null}
      <ul className={`grid gap-3 ${columns ? "sm:grid-cols-2" : ""}`} aria-hidden>
        {Array.from({ length: rows }, (_, index) => (
          <li key={index} className={`${cardClass} flex items-center gap-3`}>
            <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
            <span className="min-w-0 flex-1">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="mt-2 h-4 w-1/3" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CardGridSkeleton({
  count = 3,
  cols = 3,
  media = false,
  label,
}: {
  count?: number;
  cols?: 2 | 3;
  media?: boolean;
  label?: string;
}) {
  return (
    <div aria-busy="true" aria-live="polite">
      {label ? <span className="sr-only">{label}</span> : null}
      <ul className={`grid gap-3 ${cols === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`} aria-hidden>
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className={cardClass}>
            {media ? <Skeleton className="mb-3 aspect-[16/10] w-full" /> : null}
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="mt-3 h-7 w-4/5" />
            <Skeleton className="mt-3 h-4 w-2/3" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{children}</p>;
}

export function FilterChip({
  active,
  label,
  onClick,
  className = "",
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-10 max-w-full shrink-0 rounded-2xl border px-3 py-2 text-center text-sm font-semibold leading-tight transition duration-200 active:scale-[0.98] sm:px-4 ${
        active ? "border-lime bg-lime text-lime-ink" : "border-line bg-surface text-ink"
      } ${className}`}
    >
      {label}
    </button>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("common");
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const closeTimer = useRef<number | null>(null);
  const requestCloseRef = useRef<() => void>(() => {});

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  function requestClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    const wait = motionDuration();
    if (wait === 0) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      onCloseRef.current();
    }, wait);
  }

  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") requestCloseRef.current();
    }
    function onClosePages() {
      requestCloseRef.current();
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(CLOSE_PAGE_MODALS_EVENT, onClosePages);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(CLOSE_PAGE_MODALS_EVENT, onClosePages);
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className={`absolute inset-0 bg-black/75 ${closing ? "backdrop-out" : "backdrop-in"}`}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative flex h-[100dvh] w-full min-w-0 flex-col bg-surface pt-[env(safe-area-inset-top)] shadow-card landscape:max-h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:rounded-3xl sm:border sm:border-line sm:pt-0 ${
          closing ? "modal-out" : "modal-in"
        } ${wide ? "sm:max-w-5xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-start gap-3 px-4 pt-4 landscape:pt-2">
          <h2 className="min-w-0 flex-1 break-words font-display text-3xl font-bold leading-tight landscape:text-2xl sm:text-4xl sm:leading-none">
            {title}
          </h2>
          <button
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-background text-ink transition active:scale-[0.98]"
            onClick={requestClose}
            aria-label={t("close")}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-4 pb-4 landscape:mt-2">{children}</div>
        {footer ? (
          <div className="border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:py-2">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function IngredientSheet({ items }: { items: { name: string; grams: number | null }[] }) {
  const t = useTranslations("common");
  const locale = useLocale();
  return (
    <ul className="overflow-hidden rounded-2xl border border-line bg-background">
      {items.map((item, index) => (
        <li
          key={`${item.name}-${index}`}
          className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 first:border-t-0"
        >
          <span className="min-w-0 break-words font-semibold">{item.name}</span>
          {item.grams != null ? (
            <span className="shrink-0 font-display text-2xl font-bold leading-none text-kcal">
              {formatNumber(item.grams, locale, 0)}
              <span className="ml-1 text-sm font-semibold text-muted">{t("grams")}</span>
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const MEAL_ICONS: Record<MealType, LucideIcon> = {
  desayuno: Coffee,
  almuerzo: Apple,
  comida: Utensils,
  merienda: Cookie,
  cena: Moon,
};

export function QuickCard({
  title,
  kicker,
  kcal,
  image,
  mealType,
  onClick,
}: {
  title: string;
  kicker: string;
  kcal: number;
  image: string | null;
  mealType: MealType;
  onClick: () => void;
}) {
  const t = useTranslations("common");
  const locale = useLocale();
  const MealIcon = MEAL_ICONS[mealType];
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 text-left shadow-card transition hover:bg-background active:scale-[0.98]"
    >
      {image ? (
        <img src={image} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
      ) : (
        <span
          className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-background text-lime"
          aria-hidden
        >
          <MealIcon className="h-8 w-8" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`${eyebrowClass} block truncate`}>{kicker}</span>
        <span className="mt-1 line-clamp-2 break-words font-display text-2xl font-bold leading-tight">{title}</span>
        <span className="mt-1 block text-sm font-semibold text-kcal">
          {formatNumber(kcal, locale, 0)} {t("kcal")}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
    </button>
  );
}

export function StepSheet({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-2">
      {steps.map((step, index) => (
        <li key={`${index}-${step}`} className="flex gap-3 rounded-2xl bg-background p-3">
          <span className="font-display text-3xl font-bold leading-none text-lime">
            {String(index + 1).padStart(2, "0")}
          </span>
          <p className="min-w-0 break-words pt-1 text-base leading-snug">{step}</p>
        </li>
      ))}
    </ol>
  );
}

export function CategorySelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Category;
  onChange: (value: Category) => void;
}) {
  const t = useTranslations("categories");
  return (
    <Field label={label}>
      <select
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value as Category)}
      >
        {CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {t(category)}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function formatCookMethods(
  methods: readonly CookMethod[],
  label: (method: CookMethod) => string,
) {
  return methods.map((method) => label(method)).join(" · ");
}

export function CookMethodPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CookMethod[];
  onChange: (value: CookMethod[]) => void;
}) {
  const t = useTranslations("cookMethods");
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <div className="flex flex-wrap gap-2">
        {COOK_METHODS.map((method) => (
          <FilterChip
            key={method}
            active={value.includes(method)}
            label={t(method)}
            onClick={() => onChange(toggleCookMethod(value, method))}
          />
        ))}
      </div>
    </div>
  );
}

export function MealSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: MealType;
  onChange: (value: MealType) => void;
}) {
  const t = useTranslations("meals");
  return (
    <Field label={label}>
      <select
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value as MealType)}
      >
        {MEAL_TYPES.map((meal) => (
          <option key={meal} value={meal}>
            {t(meal)}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function UnitSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Unit;
  onChange: (value: Unit) => void;
}) {
  const t = useTranslations("units");
  return (
    <Field label={label}>
      <select
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value as Unit)}
      >
        {UNITS.map((unit) => (
          <option key={unit} value={unit}>
            {t(unit)}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function MacroLine({
  kcal,
  proteinas,
  hidratos,
  grasas,
  per100 = false,
}: {
  kcal: number;
  proteinas: number;
  hidratos: number;
  grasas: number;
  per100?: boolean;
}) {
  const t = useTranslations("common");
  const locale = useLocale();
  const grams = (value: number) => `${formatNumber(value, locale, 1)} ${t("grams")}`;
  const items = [
    { label: per100 ? t("kcalPer100") : t("kcal"), value: formatNumber(kcal, locale, 0), tone: "text-kcal" },
    { label: per100 ? t("proteinPer100") : t("protein"), value: grams(proteinas), tone: "text-protein" },
    { label: per100 ? t("carbsPer100") : t("carbs"), value: grams(hidratos), tone: "text-carbs" },
    { label: per100 ? t("fatPer100") : t("fat"), value: grams(grasas), tone: "text-fat" },
  ];
  return (
    <div>
      <p className="mb-2 text-sm font-semibold text-muted">{per100 ? t("per100") : t("portionTotals")}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((item) => (
          <li key={item.label} className="min-w-0 rounded-xl bg-background px-2 py-2 text-center">
            <p className={`break-words font-display text-2xl font-bold leading-none ${item.tone}`}>{item.value}</p>
            <p className="mt-1 break-words text-xs font-semibold uppercase leading-tight tracking-wide text-muted">
              {item.label}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
