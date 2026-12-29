"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { resendVerifyEmailAction, type AuthFormState } from "@/lib/auth-actions";

const initialState: AuthFormState = { error: "", info: "" };

function ResendButton() {
  const t = useTranslations("auth");
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-background px-3 text-sm font-semibold text-ink transition hover:border-lime active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? t("pending") : t("verifyResend")}
    </button>
  );
}

export function EmailVerifyBanner({ email }: { email: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [state, formAction] = useActionState(resendVerifyEmailAction, initialState);

  return (
    <div className="border-t border-line bg-lime/15">
      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:px-4">
        <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
          {t("verifyBanner", { email })}
        </p>
        <form action={formAction} className="flex shrink-0 items-center gap-2">
          <input type="hidden" name="locale" value={locale} />
          <ResendButton />
        </form>
      </div>
      {state.error ? (
        <p role="alert" className="mx-auto max-w-6xl px-3 pb-2 text-sm font-semibold text-danger sm:px-4">
          {state.error}
        </p>
      ) : null}
      {state.info ? (
        <p role="status" className="mx-auto max-w-6xl px-3 pb-2 text-sm font-semibold text-ink sm:px-4">
          {state.info}
        </p>
      ) : null}
    </div>
  );
}
