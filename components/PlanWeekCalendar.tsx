"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  EmptyState,
  Modal,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  eyebrowClass,
  mutedText,
} from "@/components/ui";
import {
  addDaysISO,
  formatDayMonth,
  formatWeekRange,
  formatWeekday,
  startOfWeekMonday,
  weekDaysMonday,
} from "@/lib/dates";
import { DATA_EVENT, notifyDataChanged } from "@/lib/events";
import { formatNumber } from "@/lib/format";
import { parsePlanesSemana } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import type { PlanDiario, PlanSemana } from "@/lib/types";

const DRAG_TYPE = "application/x-kcalio-plan";

type DragPayload = {
  planId: string;
  fromDate: string | null;
};

function schemaMessage(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("planes_semana") ||
    lower.includes("column") ||
    lower.includes("schema") ||
    lower.includes("relation")
  );
}

function parseDragPayload(raw: string): DragPayload | null {
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const planId = typeof record.planId === "string" ? record.planId.trim() : "";
    const fromDate =
      record.fromDate === null
        ? null
        : typeof record.fromDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(record.fromDate)
          ? record.fromDate
          : null;
    if (!planId) return null;
    if (record.fromDate !== null && record.fromDate !== undefined && fromDate === null) return null;
    return { planId, fromDate };
  } catch {
    return null;
  }
}

export function encodePlanDrag(planId: string, fromDate: string | null) {
  return JSON.stringify({ planId, fromDate } satisfies DragPayload);
}

export function PlanWeekCalendar({
  today,
  plans,
  onOpenPlan,
  onError,
  onStatus,
}: {
  today: string;
  plans: PlanDiario[];
  onOpenPlan: (plan: PlanDiario) => void;
  onError: (message: string) => void;
  onStatus: (message: string) => void;
}) {
  const t = useTranslations("plan");
  const common = useTranslations("common");
  const locale = useLocale();
  const [weekStart, setWeekStart] = useState(() => startOfWeekMonday(today));
  const [assignments, setAssignments] = useState<PlanSemana[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyDate, setBusyDate] = useState<string | null>(null);
  const [dropDate, setDropDate] = useState<string | null>(null);
  const [pickerDate, setPickerDate] = useState<string | null>(null);

  const days = useMemo(() => weekDaysMonday(weekStart), [weekStart]);
  const weekEnd = days[6] ?? weekStart;
  const thisWeekStart = startOfWeekMonday(today);
  const plansById = useMemo(() => {
    const map = new Map<string, PlanDiario>();
    for (const plan of plans) map.set(plan.id, plan);
    return map;
  }, [plans]);
  const assignmentByDate = useMemo(() => {
    const map = new Map<string, PlanSemana>();
    for (const assignment of assignments) map.set(assignment.fecha, assignment);
    return map;
  }, [assignments]);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data, error } = await supabase.from("planes_semana").select("*");
    if (error) {
      onError(schemaMessage(error.message) ? t("schema") : common("error"));
      setAssignments([]);
      setLoading(false);
      return;
    }
    setAssignments(parsePlanesSemana(data));
    setLoading(false);
  }, [common, onError, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAssignments();
    }, 0);
    window.addEventListener(DATA_EVENT, loadAssignments);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, loadAssignments);
    };
  }, [loadAssignments]);

  async function assignPlan(fecha: string, planId: string, fromDate: string | null) {
    if (fromDate === fecha) return;
    const plan = plansById.get(planId);
    if (!plan) return;
    setBusyDate(fecha);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setBusyDate(null);
      return;
    }
    const { error } = await supabase.from("planes_semana").upsert(
      {
        user_id: data.user.id,
        fecha,
        plan_id: planId,
      },
      { onConflict: "user_id,fecha" },
    );
    if (error) {
      setBusyDate(null);
      onError(schemaMessage(error.message) ? t("schema") : common("error"));
      return;
    }
    if (fromDate) {
      const { error: clearError } = await supabase
        .from("planes_semana")
        .delete()
        .eq("user_id", data.user.id)
        .eq("fecha", fromDate);
      if (clearError) {
        setBusyDate(null);
        onError(schemaMessage(clearError.message) ? t("schema") : common("error"));
        notifyDataChanged();
        return;
      }
    }
    setBusyDate(null);
    setPickerDate(null);
    onError("");
    onStatus(fromDate ? t("movedToDay") : t("assignedToDay"));
    notifyDataChanged();
  }

  async function clearDay(fecha: string) {
    setBusyDate(fecha);
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setBusyDate(null);
      return;
    }
    const { error } = await supabase
      .from("planes_semana")
      .delete()
      .eq("user_id", data.user.id)
      .eq("fecha", fecha);
    setBusyDate(null);
    if (error) {
      onError(schemaMessage(error.message) ? t("schema") : common("error"));
      return;
    }
    onError("");
    onStatus(t("removedFromDay"));
    notifyDataChanged();
  }

  function onDayDrop(fecha: string, event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setDropDate(null);
    const payload = parseDragPayload(event.dataTransfer.getData(DRAG_TYPE) || event.dataTransfer.getData("text/plain"));
    if (!payload) return;
    void assignPlan(fecha, payload.planId, payload.fromDate);
  }

  return (
    <section className="mb-8">
      <div className="mb-4 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className={eyebrowClass}>{t("weekEyebrow")}</p>
          <h2 className="mt-1 break-words font-display text-3xl font-bold leading-tight">{t("weekTitle")}</h2>
          <p className={`mt-2 ${mutedText}`}>{formatWeekRange(weekStart, weekEnd, locale)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`${buttonSecondary} px-3`}
            onClick={() => setWeekStart(addDaysISO(weekStart, -7))}
            aria-label={t("prevWeek")}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            className={buttonSecondary}
            onClick={() => setWeekStart(thisWeekStart)}
            disabled={weekStart === thisWeekStart}
          >
            {t("thisWeek")}
          </button>
          <button
            type="button"
            className={`${buttonSecondary} px-3`}
            onClick={() => setWeekStart(addDaysISO(weekStart, 7))}
            aria-label={t("nextWeek")}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
      <p className={`mb-4 ${mutedText}`}>{t("weekHint")}</p>
      {loading ? <p className={`mb-4 ${mutedText}`}>{common("loading")}</p> : null}
      <div className="grid gap-3 lg:grid-cols-7">
        {days.map((fecha) => {
          const assignment = assignmentByDate.get(fecha);
          const plan = assignment ? plansById.get(assignment.plan_id) : undefined;
          const isToday = fecha === today;
          const isDropTarget = dropDate === fecha;
          return (
            <article
              key={fecha}
              className={`${cardClass} min-h-44 ${isToday ? "border-lime" : ""} ${isDropTarget ? "bg-lime/10" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropDate(fecha);
              }}
              onDragLeave={() => {
                setDropDate((current) => (current === fecha ? null : current));
              }}
              onDrop={(event) => onDayDrop(fecha, event)}
            >
              <p className={eyebrowClass}>
                {formatWeekday(fecha, locale, "short")}
                {isToday ? ` · ${common("today")}` : ""}
              </p>
              <p className="mt-1 font-display text-2xl font-bold leading-none">{formatDayMonth(fecha, locale)}</p>
              {plan ? (
                <div
                  className="mt-3 cursor-grab rounded-2xl border border-line bg-background p-3 active:cursor-grabbing"
                  draggable
                  onDragStart={(event) => {
                    const payload = encodePlanDrag(plan.id, fecha);
                    event.dataTransfer.setData(DRAG_TYPE, payload);
                    event.dataTransfer.setData("text/plain", payload);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                >
                  <p className="break-words text-sm font-semibold leading-tight">{plan.nombre}</p>
                  <p className={`mt-1 text-sm ${mutedText}`}>
                    {t("kcalLine", { kcal: formatNumber(plan.objetivo_kcal, locale) })}
                  </p>
                </div>
              ) : (
                <p className={`mt-3 text-sm ${mutedText}`}>{t("emptyDay")}</p>
              )}
              <div className="mt-3 flex flex-col gap-2">
                {plan ? (
                  <>
                    <button
                      type="button"
                      draggable={false}
                      className={`${buttonPrimary} w-full px-3 text-sm`}
                      onClick={() => onOpenPlan(plan)}
                    >
                      {t("openPlan")}
                    </button>
                    <button
                      type="button"
                      draggable={false}
                      className={`${buttonSecondary} w-full px-3 text-sm`}
                      disabled={busyDate === fecha || plans.length === 0}
                      onClick={() => setPickerDate(fecha)}
                    >
                      {t("changeDay")}
                    </button>
                    <button
                      type="button"
                      draggable={false}
                      className={`${buttonDanger} w-full px-3 text-sm`}
                      disabled={busyDate === fecha}
                      onClick={() => void clearDay(fecha)}
                    >
                      {t("removeFromDay")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    draggable={false}
                    className={`${buttonSecondary} w-full px-3 text-sm`}
                    disabled={busyDate === fecha || plans.length === 0}
                    onClick={() => setPickerDate(fecha)}
                  >
                    {t("addToDay")}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {pickerDate ? (
        <Modal title={t("pickPlan")} onClose={() => setPickerDate(null)}>
          {plans.length === 0 ? (
            <EmptyState>{t("emptyPlans")}</EmptyState>
          ) : (
            <div className="grid gap-2">
              {plans.map((plan) => (
                <button
                  key={plan.id}
                  type="button"
                  className={`${cardClass} w-full text-left transition hover:border-lime`}
                  disabled={busyDate === pickerDate}
                  onClick={() => void assignPlan(pickerDate, plan.id, null)}
                >
                  <p className="break-words font-semibold">{plan.nombre}</p>
                  <p className={`mt-1 text-sm ${mutedText}`}>
                    {t("kcalLine", { kcal: formatNumber(plan.objetivo_kcal, locale) })}
                  </p>
                </button>
              ))}
            </div>
          )}
        </Modal>
      ) : null}
    </section>
  );
}
