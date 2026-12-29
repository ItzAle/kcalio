"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { buttonPrimary, cardClass, inputClass } from "@/components/ui";
import { signInAction, type AuthFormState } from "@/lib/auth-actions";

const initialState: AuthFormState = { error: "", info: "" };

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${buttonPrimary} w-full`} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

export function AuthForm({ confirmFailed = false }: { confirmFailed?: boolean }) {
  const t = useTranslations("auth");
  const common = useTranslations("common");
  const locale = useLocale();
  const [state, formAction] = useActionState(signInAction, initialState);
  const error = state.error || (confirmFailed ? t("confirmFailed") : "");

  return (
    <form action={formAction} className={`${cardClass} mx-auto flex w-full max-w-md flex-col gap-4`}>
      <input type="hidden" name="locale" value={locale} />
      <p className="font-display text-sm font-bold uppercase tracking-[0.18em] text-lime">{common("appName")}</p>
      <h1 className="break-words font-display text-3xl font-bold leading-tight sm:text-4xl sm:leading-none">{t("loginTitle")}</h1>
      <label className="text-base">
        <span className="mb-1.5 block text-sm font-semibold">{t("email")}</span>
        <input
          className={inputClass}
          type="email"
          name="email"
          autoComplete="email"
          required
          aria-invalid={error ? true : undefined}
        />
      </label>
      <label className="text-base">
        <span className="mb-1.5 block text-sm font-semibold">{t("password")}</span>
        <input
          className={inputClass}
          type="password"
          name="password"
          autoComplete="current-password"
          minLength={6}
          required
          aria-invalid={error ? true : undefined}
        />
        <span className="mt-1 block text-sm text-muted">{t("passwordHint")}</span>
      </label>
      {error ? (
        <p
          role="alert"
          className="rounded-2xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger"
        >
          {error}
        </p>
      ) : null}
      <SubmitButton label={t("submitLogin")} pendingLabel={t("pending")} />
      <p className="text-base text-muted">
        {t("noAccount")}{" "}
        <Link href="/registro" className="font-semibold text-ink">
          {t("registerLink")}
        </Link>
      </p>
      <Link href="/" className="text-sm font-semibold text-kcal">
        {t("backHome")}
      </Link>
      <p className="text-sm text-muted">
        {t.rich("legalLinks", {
          terms: (chunks) => (
            <Link href="/terminos" className="font-semibold text-ink underline-offset-4 hover:underline">
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link href="/privacidad" className="font-semibold text-ink underline-offset-4 hover:underline">
              {chunks}
            </Link>
          ),
          cookies: (chunks) => (
            <Link href="/cookies" className="font-semibold text-ink underline-offset-4 hover:underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </form>
  );
}
