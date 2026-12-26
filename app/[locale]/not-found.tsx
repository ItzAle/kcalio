import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("common");
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="break-words font-display text-3xl font-bold sm:text-4xl">{t("notFound")}</h1>
      <Link href="/" className="mt-4 inline-flex font-semibold text-kcal">
        {t("backHome")}
      </Link>
    </div>
  );
}
