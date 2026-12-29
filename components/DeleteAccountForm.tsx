"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { buttonDanger, errorText, inputClass } from "@/components/ui";
import { deleteAccountAction, type AuthFormState } from "@/lib/auth-actions";

const initialState: AuthFormState = { error: "", info: "" };

function SubmitButton() {
  const t = useTranslations("auth");
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={buttonDanger} disabled={pending} aria-busy={pending}>
      {pending ? t("deletePending") : t("deleteAccount")}
    </button>
  );
}

export function DeleteAccountForm() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [state, formAction] = useActionState(deleteAccountAction, initialState);

  return (
    <form action={formAction} className="mt-8 grid gap-3 rounded-2xl border border-line bg-surface p-4">
      <input type="hidden" name="locale" value={locale} />
      <p className="text-sm text-muted">{t("deleteHint")}</p>
      <label className="text-base">
        <span className="mb-1.5 block text-sm font-semibold">{t("deleteConfirm")}</span>
        <input className={inputClass} name="confirm" autoComplete="off" required />
      </label>
      {state.error ? (
        <p role="alert" className={errorText}>
          {state.error}
        </p>
      ) : null}
      <SubmitButton />
    </form>
  );
}
