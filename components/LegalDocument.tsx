import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { type LegalPath } from "@/lib/site";

type LegalDoc = "terms" | "privacy" | "cookies" | "notice";

type LegalSection = {
  title: string;
  body: string;
};

const DOC_PATH: Record<LegalDoc, LegalPath> = {
  terms: "/terminos",
  privacy: "/privacidad",
  cookies: "/cookies",
  notice: "/aviso-legal",
};

function parseSections(value: unknown): LegalSection[] {
  if (!Array.isArray(value)) return [];
  const sections: LegalSection[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { title?: unknown; body?: unknown };
    if (typeof record.title !== "string" || typeof record.body !== "string") continue;
    sections.push({ title: record.title, body: record.body });
  }
  return sections;
}

function paragraphs(body: string) {
  return body
    .split(/\n\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export async function LegalDocument({ doc }: { doc: LegalDoc }) {
  const t = await getTranslations("legal");
  const footer = await getTranslations("footer");
  const sections = parseSections(t.raw(`${doc}Sections`));
  const currentPath = DOC_PATH[doc];

  const related: { href: LegalPath; label: string }[] = [
    { href: "/terminos", label: footer("terms") },
    { href: "/privacidad", label: footer("privacy") },
    { href: "/cookies", label: footer("cookies") },
    { href: "/aviso-legal", label: footer("notice") },
    { href: "/ayuda", label: footer("help") },
  ];

  return (
    <article className="mx-auto w-full min-w-0 max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("eyebrow")}</p>
      <h1 className="mt-3 break-words font-display text-4xl font-bold leading-tight sm:text-5xl sm:leading-none">
        {t(`${doc}Title`)}
      </h1>
      <p className="mt-3 text-sm text-muted">{t("updated", { date: t("updatedDate") })}</p>
      <p className="mt-6 text-base leading-relaxed text-muted">{t(`${doc}Intro`)}</p>
      <div className="mt-8 flex flex-col gap-8">
        {sections.map((section) => (
          <section key={section.title} className="min-w-0">
            <h2 className="break-words font-display text-2xl font-bold leading-tight sm:text-3xl">{section.title}</h2>
            <div className="mt-3 flex flex-col gap-3">
              {paragraphs(section.body).map((paragraph) => (
                <p key={paragraph} className="text-base leading-relaxed text-muted">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>
      <nav className="mt-12 border-t border-line pt-6" aria-label={t("related")}>
        <p className="text-sm font-semibold text-ink">{t("related")}</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          {related
            .filter((item) => item.href !== currentPath)
            .map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-sm font-semibold text-kcal underline-offset-4 hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </article>
  );
}
