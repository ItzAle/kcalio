"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { GeneratePulse } from "@/components/GeneratePulse";
import {
  CategorySelect,
  CookMethodPicker,
  Field,
  MealSelect,
  Modal,
  UnitSelect,
  buttonPrimary,
  buttonSecondary,
  inputClass,
} from "@/components/ui";
import { normalizeName, pantryItems, type IngestProduct, type IngestRecipe, type IngestResult } from "@/lib/ingest";
import { recipeSourceUrl } from "@/lib/recipe-link";
import { publishCommunity } from "@/lib/community";
import { notifyDataChanged } from "@/lib/events";
import { rememberIngredients } from "@/lib/pantry";
import { createClient } from "@/lib/supabase/client";
import { jobErrorCode, postJob, waitForJob } from "@/lib/poll-job";
import { isLocale, type Ingredient } from "@/lib/types";

const MAX_BYTES = 50 * 1024 * 1024;

type Phase = "pick" | "upload" | "review";

function emptyIngredient(): Ingredient {
  return {
    producto_id: null,
    nombre: "",
    gramos_base: 100,
    kcal_100g: 0,
    proteinas_100g: 0,
    hidratos_100g: 0,
    grasas_100g: 0,
  };
}

function isMp4(file: File) {
  return file.type === "video/mp4" || file.name.toLowerCase().endsWith(".mp4");
}

export function VideoIngestModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations("video");
  const common = useTranslations("common");
  const shopping = useTranslations("shopping");
  const recipes = useTranslations("recipes");
  const locale = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const linkModeRef = useRef(false);
  const [phase, setPhase] = useState<Phase>("pick");
  const [progress, setProgress] = useState(0);
  const [linkMode, setLinkMode] = useState(false);
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<IngestResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"recipe" | "ingredients">("recipe");
  const lastFileRef = useRef<File | null>(null);
  const [retryable, setRetryable] = useState(false);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      abortRef.current?.abort();
    };
  }, []);

  function fail(code: string) {
    if (code === "unauthorized") setError(t("unauthorized"));
    else if (code === "config") setError(t("config"));
    else if (code === "model") setError(t("model"));
    else if (code === "busy") setError(linkModeRef.current ? t("busyLink") : t("busy"));
    else if (code === "too_large") setError(t("tooLarge"));
    else if (code === "invalid_file") setError(t("invalidType"));
    else if (code === "invalid_url") setError(t("invalidUrl"));
    else if (code === "unreadable") setError(t("unreadable"));
    else if (code === "network") setError(t("network"));
    else setError(linkModeRef.current ? t("linkFailed") : t("failed"));
    setPhase("pick");
  }

  function showResult(body: IngestResult) {
    setResult(body);
    setTab(body.recipe ? "recipe" : "ingredients");
    setPhase("review");
  }

  function startUpload(file: File) {
    if (!isMp4(file)) {
      setError(t("invalidType"));
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t("tooLarge"));
      return;
    }
    lastFileRef.current = file;
    setRetryable(true);
    setError("");
    linkModeRef.current = false;
    setLinkMode(false);
    abortRef.current?.abort();
    setPhase("upload");
    setProgress(0);
    const form = new FormData();
    form.set("video", file);
    form.set("locale", locale);
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/ingest-video");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 85));
      }
    };
    xhr.onload = () => {
      if (xhr.status === 0) return;
      setProgress(90);
      let body: { error?: string; jobId?: string } = {};
      try {
        body = JSON.parse(xhr.responseText) as { error?: string; jobId?: string };
      } catch {
        fail("gemini");
        return;
      }
      if (xhr.status === 202 && body.jobId) {
        const controller = new AbortController();
        abortRef.current = controller;
        void waitForJob(body.jobId, 180_000, controller.signal)
          .then((payload) => {
            setProgress(100);
            showResult(payload as IngestResult);
          })
          .catch((error: unknown) => {
            if (error instanceof DOMException && error.name === "AbortError") return;
            fail(jobErrorCode(error));
          });
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300 || body.error) {
        fail(body.error ?? "gemini");
        return;
      }
      setProgress(100);
      showResult(body as IngestResult);
    };
    xhr.onerror = () => fail("network");
    xhr.ontimeout = () => fail("network");
    xhr.send(form);
  }

  function startLink() {
    const value = link.trim();
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      setError(t("invalidUrl"));
      return;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      setError(t("invalidUrl"));
      return;
    }
    setError("");
    setRetryable(true);
    linkModeRef.current = true;
    setLinkMode(true);
    xhrRef.current?.abort();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase("upload");
    setProgress(12);
    void postJob(
      "/api/ingest-link",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: value, locale }),
        signal: controller.signal,
      },
      180_000,
    )
      .then((payload) => {
        setProgress(100);
        showResult(payload as IngestResult);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        fail(jobErrorCode(error) === "network" ? "network" : jobErrorCode(error));
      });
  }

  useEffect(() => {
    if (phase !== "upload" || !linkMode) return;
    const id = window.setInterval(() => {
      setProgress((value) => (value >= 90 ? value : value + 3));
    }, 500);
    return () => window.clearInterval(id);
  }, [phase, linkMode]);

  function updateProduct(index: number, patch: Partial<IngestProduct>) {
    setResult((current) => {
      if (!current) return current;
      return {
        ...current,
        products: current.products.map((product, productIndex) =>
          productIndex === index ? { ...product, ...patch } : product,
        ),
      };
    });
  }

  function updateRecipe(patch: Partial<IngestRecipe>) {
    setResult((current) => {
      if (!current?.recipe) return current;
      return { ...current, recipe: { ...current.recipe, ...patch } };
    });
  }

  function updateIngredient(index: number, patch: Partial<Ingredient>) {
    setResult((current) => {
      if (!current?.recipe) return current;
      return {
        ...current,
        recipe: {
          ...current.recipe,
          ingredientes: current.recipe.ingredientes.map((ingredient, ingredientIndex) =>
            ingredientIndex === index ? { ...ingredient, ...patch } : ingredient,
          ),
        },
      };
    });
  }

  async function confirm() {
    if (!result) return;
    const stock = pantryItems(result);
    const recipeReady = Boolean(result.recipe && result.recipe.nombre.trim() && result.recipe.ingredientes.length > 0);
    if (result.recipe && !recipeReady) {
      setError(common("required"));
      return;
    }
    const shouldPublish = recipeReady || stock.some((item) => item.nombre.trim());
    if (!shouldPublish) {
      setError(t("noneDetected"));
      return;
    }

    setSaving(true);
    setError("");
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setSaving(false);
      setError(t("unauthorized"));
      return;
    }

    const remembered = await rememberIngredients(supabase, userId, stock);
    if (remembered.error) {
      setSaving(false);
      setError(common("error"));
      return;
    }
    const knownProducts = remembered.ids;

    if (result.recipe && recipeReady) {
      const { error: recipeError } = await supabase.from("recetas").insert({
        user_id: userId,
        nombre: result.recipe.nombre.trim(),
        tipo_comida: result.recipe.tipo_comida,
        metodos_coccion: result.recipe.metodos_coccion,
        tiempo_min: result.recipe.tiempo_min,
        ingredientes: result.recipe.ingredientes.map((ingredient) => ({
          ...ingredient,
          producto_id:
            knownProducts.get(normalizeName(ingredient.nombre)) ?? ingredient.producto_id,
        })),
        preparacion: result.recipe.preparacion.map((step) => step.trim()).filter(Boolean),
        enlace: linkMode ? recipeSourceUrl(link) : null,
      });
      if (recipeError) {
        const message = recipeError.message.toLowerCase();
        setSaving(false);
        setError(
          message.includes("metodos_coccion") || message.includes("enlace")
            ? recipes("missingCookSchema")
            : common("error"),
        );
        return;
      }
    }

    if (shouldPublish && isLocale(locale)) {
      const publishError = await publishCommunity(supabase, userId, result);
      if (publishError) {
        setSaving(false);
        setError(
          publishError.includes("recetas_globales") || publishError.includes("ingredientes_globales")
            ? t("missingTable")
            : common("error"),
        );
        return;
      }
    }

    notifyDataChanged();
    setSaving(false);
    onClose();
  }

  const nothingDetected = result !== null && result.products.length === 0 && !result.recipe;

  return (
    <Modal
      title={t("title")}
      onClose={() => {
        xhrRef.current?.abort();
        abortRef.current?.abort();
        onClose();
      }}
    >
      {phase === "pick" ? (
        <div className="space-y-4">
          <div
            className={`rounded-2xl border-2 border-dashed px-4 py-10 text-center transition ${
              dragging ? "border-lime bg-lime/10" : "border-line bg-background"
            }`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const file = event.dataTransfer.files[0];
              if (file) startUpload(file);
            }}
          >
            <p className="break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{t("drop")}</p>
            <p className="mx-auto mt-3 max-w-md text-base text-muted">{t("hint")}</p>
            <button type="button" className={`${buttonPrimary} mt-4`} onClick={() => inputRef.current?.click()}>
              {t("browse")}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="video/mp4,.mp4"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) startUpload(file);
              }}
            />
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted">
            <span className="h-px flex-1 bg-line" />
            {t("or")}
            <span className="h-px flex-1 bg-line" />
          </div>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              startLink();
            }}
          >
            <Field label={t("linkLabel")}>
              <input
                className={inputClass}
                type="url"
                inputMode="url"
                placeholder={t("linkPlaceholder")}
                value={link}
                onChange={(event) => setLink(event.target.value)}
              />
            </Field>
            <p className="text-sm text-muted">{t("linkHint")}</p>
            <button type="submit" className={buttonPrimary}>
              {t("analyzeLink")}
            </button>
          </form>
          {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
          {error && retryable ? (
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => {
                if (link.trim()) startLink();
                else if (lastFileRef.current) startUpload(lastFileRef.current);
              }}
            >
              {t("retry")}
            </button>
          ) : null}
        </div>
      ) : null}

      {phase === "upload" ? (
        <div className="space-y-3">
          <GeneratePulse
            label={linkMode ? t("analyzingLink") : progress < 100 ? t("uploading") : t("analyzing")}
          />
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("progress")}</p>
        </div>
      ) : null}

      {phase === "review" && result ? (
        <div className="space-y-6">
          <div>
            <h3 className="font-display text-2xl font-bold">{t("reviewTitle")}</h3>
            <p className="mt-1 text-sm text-muted">
              {result.kind === "receta" ? t("kindReceta") : result.kind === "ambos" ? t("kindAmbos") : t("kindCompra")}
            </p>
            {linkMode && recipeSourceUrl(link) ? (
              <p className="mt-2 break-all text-sm text-muted">{t("linkSaved", { url: recipeSourceUrl(link) ?? "" })}</p>
            ) : null}
          </div>
          {nothingDetected ? <p className="text-sm font-semibold text-carbs">{t("noneDetected")}</p> : null}

          <div className="flex gap-1 rounded-2xl bg-background p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "recipe"}
              disabled={!result.recipe}
              className={`min-h-11 flex-1 rounded-xl px-2 text-center text-sm font-semibold leading-tight ${tab === "recipe" ? "bg-lime text-lime-ink" : "text-muted"}`}
              onClick={() => setTab("recipe")}
            >
              {t("recipe")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "ingredients"}
              className={`min-h-11 flex-1 rounded-xl px-2 text-center text-sm font-semibold leading-tight ${tab === "ingredients" ? "bg-lime text-lime-ink" : "text-muted"}`}
              onClick={() => setTab("ingredients")}
            >
              {t("ingredients")}
            </button>
          </div>
          <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
            {tab === "recipe" ? (
              result.recipe ? (
                <RecipeReview part="recipe" recipe={result.recipe} onRecipe={updateRecipe} onIngredient={updateIngredient} />
              ) : (
                <p className="text-base text-muted">{t("noRecipe")}</p>
              )
            ) : (
              <>
                {result.recipe ? (
                  <RecipeReview part="ingredients" recipe={result.recipe} onRecipe={updateRecipe} onIngredient={updateIngredient} />
                ) : null}
                {result.products.length === 0 && !result.recipe ? (
                  <p className="text-base text-muted">{t("noIngredients")}</p>
                ) : null}
                {result.products.map((product, index) => (
                <div
                  key={`product-${index}`}
                  className="grid gap-3 rounded-2xl border border-line bg-background p-3 sm:grid-cols-2"
                >
                  <Field label={common("name")}>
                    <input
                      className={inputClass}
                      value={product.nombre}
                      onChange={(event) => updateProduct(index, { nombre: event.target.value })}
                    />
                  </Field>
                  <CategorySelect
                    label={common("category")}
                    value={product.categoria}
                    onChange={(categoria) => updateProduct(index, { categoria })}
                  />
                  <Field label={common("kcalPer100")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={product.kcal_100g}
                      onChange={(event) => updateProduct(index, { kcal_100g: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label={common("proteinPer100")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={product.proteinas_100g}
                      onChange={(event) => updateProduct(index, { proteinas_100g: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label={common("carbsPer100")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={product.hidratos_100g}
                      onChange={(event) => updateProduct(index, { hidratos_100g: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label={common("fatPer100")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={product.grasas_100g}
                      onChange={(event) => updateProduct(index, { grasas_100g: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <Field label={shopping("quantity")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={product.cantidad}
                      onChange={(event) => updateProduct(index, { cantidad: Number(event.target.value) || 0 })}
                    />
                  </Field>
                  <UnitSelect
                    label={shopping("unit")}
                    value={product.unidad}
                    onChange={(unidad) => updateProduct(index, { unidad })}
                  />
                  <div className="sm:col-span-2">
                    <Field label={common("notes")}>
                      <input
                        className={inputClass}
                        value={product.notas}
                        onChange={(event) => updateProduct(index, { notas: event.target.value })}
                      />
                    </Field>
                  </div>
                </div>
              ))}
              </>
            )}
          </div>
          <p className="text-sm text-muted">{t("saveQuiet")}</p>
          {shouldShowPublish(result) ? <p className="text-sm text-muted">{t("publishNote")}</p> : null}
          {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
          <button type="button" className={buttonPrimary} disabled={saving || nothingDetected} onClick={confirm}>
            {saving ? t("saving") : t("confirm")}
          </button>
        </div>
      ) : null}
    </Modal>
  );
}

function shouldShowPublish(result: IngestResult) {
  return (
    Boolean(result.recipe && result.recipe.nombre.trim() && result.recipe.ingredientes.length > 0) ||
    result.products.some((product) => product.nombre.trim())
  );
}

function RecipeReview({
  part,
  recipe,
  onRecipe,
  onIngredient,
}: {
  part: "recipe" | "ingredients";
  recipe: IngestRecipe;
  onRecipe: (patch: Partial<IngestRecipe>) => void;
  onIngredient: (index: number, patch: Partial<Ingredient>) => void;
}) {
  const common = useTranslations("common");
  const recipes = useTranslations("recipes");

  if (part === "ingredients") {
    return (
      <div className="space-y-3">
        {recipe.ingredientes.map((ingredient, index) => (
          <div key={`ingredient-${index}`} className="grid gap-2 rounded-2xl border border-line bg-background p-3">
            <Field label={common("name")}>
              <input
                className={inputClass}
                value={ingredient.nombre}
                onChange={(event) => onIngredient(index, { nombre: event.target.value })}
              />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={recipes("baseGrams")}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={ingredient.gramos_base}
                  onChange={(event) => onIngredient(index, { gramos_base: Number(event.target.value) || 0 })}
                />
              </Field>
              <Field label={common("kcalPer100")}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={ingredient.kcal_100g}
                  onChange={(event) => onIngredient(index, { kcal_100g: Number(event.target.value) || 0 })}
                />
              </Field>
              <Field label={common("proteinPer100")}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={ingredient.proteinas_100g}
                  onChange={(event) => onIngredient(index, { proteinas_100g: Number(event.target.value) || 0 })}
                />
              </Field>
              <Field label={common("carbsPer100")}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={ingredient.hidratos_100g}
                  onChange={(event) => onIngredient(index, { hidratos_100g: Number(event.target.value) || 0 })}
                />
              </Field>
              <Field label={common("fatPer100")}>
                <input
                  className={inputClass}
                  inputMode="decimal"
                  value={ingredient.grasas_100g}
                  onChange={(event) => onIngredient(index, { grasas_100g: Number(event.target.value) || 0 })}
                />
              </Field>
            </div>
          </div>
        ))}
        <button
          type="button"
          className={buttonSecondary}
          onClick={() => onRecipe({ ingredientes: [...recipe.ingredientes, emptyIngredient()] })}
        >
          {recipes("addIngredient")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Field label={common("name")}>
        <input
          className={inputClass}
          value={recipe.nombre}
          onChange={(event) => onRecipe({ nombre: event.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <MealSelect
          label={recipes("mealType")}
          value={recipe.tipo_comida}
          onChange={(tipo_comida) => onRecipe({ tipo_comida })}
        />
        <Field label={recipes("time")}>
          <input
            className={inputClass}
            inputMode="numeric"
            value={recipe.tiempo_min}
            onChange={(event) => onRecipe({ tiempo_min: Number(event.target.value) || 0 })}
          />
        </Field>
      </div>
      <CookMethodPicker
        label={recipes("cookMethods")}
        value={recipe.metodos_coccion}
        onChange={(metodos_coccion) => onRecipe({ metodos_coccion })}
      />
      <h5 className="text-sm font-medium">{recipes("steps")}</h5>
      {recipe.preparacion.map((step, index) => (
        <Field key={`step-${index}`} label={recipes("stepLabel", { number: index + 1 })}>
          <input
            className={inputClass}
            value={step}
            onChange={(event) =>
              onRecipe({
                preparacion: recipe.preparacion.map((item, stepIndex) =>
                  stepIndex === index ? event.target.value : item,
                ),
              })
            }
          />
        </Field>
      ))}
      <button
        type="button"
        className={buttonSecondary}
        onClick={() => onRecipe({ preparacion: [...recipe.preparacion, ""] })}
      >
        {recipes("addStep")}
      </button>
    </div>
  );
}
