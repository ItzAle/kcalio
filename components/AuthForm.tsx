"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buttonPrimary, cardClass, inputClass } from "@/components/ui";
import { signInAction, signUpAction, type AuthFormState } from "@/lib/auth-actions";

const initialState: AuthFormState = { error: "", info: "" };

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={buttonPrimary} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslations("auth");
  const common = useTranslations("common");
  const locale = useLocale();
  const register = mode === "register";
  const action = register ? signUpAction : signInAction;
  const [state, formAction] = useActionState(action, initialState);

  return (
    <form action={formAction} className={`${cardClass} mx-auto flex w-full max-w-md flex-col gap-4`}>
      <input type="hidden" name="locale" value={locale} />
      <p className="font-display text-sm font-bold uppercase tracking-[0.18em] text-lime">{common("appName")}</p>
      <h1 className="font-display text-4xl font-bold leading-none">
        {register ? t("registerTitle") : t("loginTitle")}
      </h1>
      <label className="text-base">
        <span className="mb-1.5 block text-sm font-semibold">{t("email")}</span>
        <input
          className={inputClass}
          type="email"
          name="email"
          autoComplete="email"
          required
          aria-invalid={state.error ? true : undefined}
        />
      </label>
      {register ? (
        <label className="text-base">
          <span className="mb-1.5 block text-sm font-semibold">{t("username")}</span>
          <input
            className={inputClass}
            type="text"
            name="username"
            autoComplete="username"
            minLength={3}
            maxLength={20}
            pattern="[A-Za-z0-9_]{3,20}"
            required
            aria-invalid={state.error ? true : undefined}
          />
          <span className="mt-1 block text-sm text-muted">{t("usernameHint")}</span>
        </label>
      ) : null}
      <label className="text-base">
        <span className="mb-1.5 block text-sm font-semibold">{t("password")}</span>
        <input
          className={inputClass}
          type="password"
          name="password"
          autoComplete={register ? "new-password" : "current-password"}
          minLength={6}
          required
          aria-invalid={state.error ? true : undefined}
        />
        <span className="mt-1 block text-sm text-muted">{t("passwordHint")}</span>
      </label>
      {state.error ? (
        <p
          role="alert"
          className="rounded-2xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger"
        >
          {state.error}
        </p>
      ) : null}
      {state.info ? (
        <p role="status" className="rounded-2xl border border-lime/40 bg-lime/15 px-3 py-2 text-sm font-semibold text-ink">
          {state.info}
        </p>
      ) : null}
      <SubmitButton
        label={register ? t("submitRegister") : t("submitLogin")}
        pendingLabel={t("pending")}
      />
      {register ? (
        <p className="text-base text-muted">
          {t("hasAccount")}{" "}
          <Link href="/login" className="font-semibold text-ink">
            {t("loginLink")}
          </Link>
        </p>
      ) : (
        <p className="text-base text-muted">
          {t("noAccount")}{" "}
          <Link href="/registro" className="font-semibold text-ink">
            {t("registerLink")}
          </Link>
        </p>
      )}
    </form>
  );
}
