"use client";

import { ChevronRight, Copy, Play, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { GymShell } from "@/components/GymShell";
import {
  EmptyState,
  Field,
  ListSkeleton,
  Modal,
  PageHeader,
  Status,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  inputClass,
} from "@/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { asRecord, asString, parseGymRoutineExercises, parseGymRoutines } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import type { GymRoutine } from "@/lib/gym";

type RoutineCard = GymRoutine & { exerciseCount: number };

export function GymRoutinesView() {
  const t = useTranslations("gym");
  const common = useTranslations("common");
  const router = useRouter();
  const [routines, setRoutines] = useState<RoutineCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const [routineResult, exerciseResult] = await Promise.all([
      supabase.from("rutinas_gym").select("*").order("updated_at", { ascending: false }),
      supabase.from("rutina_ejercicios").select("id, rutina_id"),
    ]);
    if (routineResult.error || exerciseResult.error) {
      const message = `${routineResult.error?.message ?? ""} ${exerciseResult.error?.message ?? ""}`;
      setError(message.includes("rutinas_gym") || message.includes("rutina_ejercicios") ? t("missingTables") : common("error"));
      setLoading(false);
      return;
    }
    const parsed = parseGymRoutines(routineResult.data);
    const counts = new Map<string, number>();
    for (const row of exerciseResult.data ?? []) {
      const record = asRecord(row);
      const routineId = asString(record?.rutina_id);
      if (!routineId) continue;
      counts.set(routineId, (counts.get(routineId) ?? 0) + 1);
    }
    setRoutines(parsed.map((routine) => ({ ...routine, exerciseCount: counts.get(routine.id) ?? 0 })));
    setError("");
    setLoading(false);
  }, [common, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createRoutine() {
    const nombre = name.trim();
    if (!nombre) {
      setError(t("missingRoutineName"));
      return;
    }
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setError(common("error"));
      return;
    }
    const { data, error: insertError } = await supabase
      .from("rutinas_gym")
      .insert({ user_id: userId, nombre })
      .select("*")
      .single();
    if (insertError || !data) {
      setError(common("error"));
      return;
    }
    setCreating(false);
    setName("");
    router.push(`/gym/routines/${data.id}`);
  }

  async function duplicateRoutine(routine: RoutineCard) {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setError(common("error"));
      return;
    }
    const { data: created, error: insertError } = await supabase
      .from("rutinas_gym")
      .insert({ user_id: userId, nombre: `${routine.nombre} (${t("duplicateSuffix")})` })
      .select("*")
      .single();
    if (insertError || !created) {
      setError(common("error"));
      return;
    }
    const { data: items, error: loadError } = await supabase
      .from("rutina_ejercicios")
      .select("*")
      .eq("rutina_id", routine.id)
      .order("orden");
    if (loadError) {
      setError(common("error"));
      return;
    }
    const copies = parseGymRoutineExercises(items).map((item) => ({
      rutina_id: created.id,
      user_id: userId,
      exercise_id: item.exercise_id,
      orden: item.orden,
      series_objetivo: item.series_objetivo,
      reps_objetivo: item.reps_objetivo,
      peso_objetivo_kg: item.peso_objetivo_kg,
      descanso_seg: item.descanso_seg,
    }));
    if (copies.length > 0) {
      const { error: copyError } = await supabase.from("rutina_ejercicios").insert(copies);
      if (copyError) {
        setError(common("error"));
        return;
      }
    }
    setStatus(t("routineDuplicated"));
    await load();
  }

  async function deleteRoutine(routine: RoutineCard) {
    if (!window.confirm(common("confirmDelete"))) return;
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase
      .from("rutinas_gym")
      .delete()
      .eq("id", routine.id)
      .eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    setStatus(t("routineDeleted"));
    await load();
  }

  return (
    <GymShell>
      <PageHeader
        title={t("tabRoutines")}
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/programa" className={buttonSecondary}>
              {t("programLink")}
            </Link>
            <button type="button" className={buttonPrimary} onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("createRoutine")}
            </button>
          </div>
        }
      />
      <Status>{status}</Status>
      {error ? <p className="mb-4 text-sm font-medium text-danger">{error}</p> : null}
      {loading ? <ListSkeleton label={common("loading")} /> : null}
      {!loading && routines.length === 0 ? <EmptyState>{t("noRoutines")}</EmptyState> : null}
      <ul className="grid gap-3">
        {routines.map((routine) => (
          <li key={routine.id} className={cardClass}>
            <Link
              href={`/gym/routines/${routine.id}`}
              className="-mx-1 flex items-center gap-3 rounded-xl px-1 py-1 transition hover:bg-background"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-display text-2xl font-bold leading-tight">{routine.nombre}</span>
                <span className="mt-1 block text-sm text-muted">
                  {t("exerciseCount", { count: routine.exerciseCount })}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
            </Link>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/gym/workout/${routine.id}`} className={buttonPrimary}>
                <Play className="h-4 w-4" aria-hidden />
                {t("startWorkout")}
              </Link>
              <button type="button" className={buttonSecondary} onClick={() => void duplicateRoutine(routine)}>
                <Copy className="h-4 w-4" aria-hidden />
                {t("duplicateRoutine")}
              </button>
              <button type="button" className={buttonDanger} onClick={() => void deleteRoutine(routine)}>
                {common("delete")}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {creating ? (
        <Modal
          title={t("createRoutine")}
          onClose={() => setCreating(false)}
          footer={
            <button type="button" className={`${buttonPrimary} w-full`} onClick={() => void createRoutine()}>
              {t("saveRoutine")}
            </button>
          }
        >
          <Field label={t("routineName")}>
            <input
              className={inputClass}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("routineNamePlaceholder")}
            />
          </Field>
        </Modal>
      ) : null}
    </GymShell>
  );
}
