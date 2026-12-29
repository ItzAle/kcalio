"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { buttonPrimary } from "@/components/ui";
import { Link } from "@/i18n/navigation";

const NOTICE_KEY = "fatfit-cookie-notice";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function readAccepted() {
  return window.localStorage.getItem(NOTICE_KEY) === "1";
}

function readReady() {
  return true;
}

function serverReady() {
  return false;
}

function serverAccepted() {
  return true;
}

export function CookieNotice({ padForAppNav = false }: { padForAppNav?: boolean }) {
  const t = useTranslations("cookieNotice");
  const ready = useSyncExternalStore(subscribe, readReady, serverReady);
  const accepted = useSyncExternalStore(subscribe, readAccepted, serverAccepted);

  if (!ready || accepted) return null;

  return (
    <div
      className={`fixed inset-x-0 z-30 px-3 sm:px-4 ${
        padForAppNav ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4" : "bottom-4"
      }`}
    >
      <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-3 rounded-[1.5rem] border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-muted">
          {t("text")}{" "}
          <Link href="/cookies" className="font-semibold text-ink underline-offset-4 hover:underline">
            {t("policy")}
          </Link>
        </p>
        <button
          type="button"
          className={`${buttonPrimary} min-h-11 shrink-0 px-4 text-sm`}
          onClick={() => {
            window.localStorage.setItem(NOTICE_KEY, "1");
            window.dispatchEvent(new Event("storage"));
          }}
        >
          {t("accept")}
        </button>
      </div>
    </div>
  );
}
