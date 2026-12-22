import { getTranslations } from "next-intl/server";

export async function ConfigMissing() {
  const t = await getTranslations("common");
  return (
    <p className="rounded-2xl border border-carbs bg-surface p-4 text-base text-ink shadow-card">
      {t("configMissing")}
    </p>
  );
}
