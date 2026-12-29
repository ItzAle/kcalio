import { Mail } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InstagramIcon, XIcon } from "@/components/SocialIcons";
import { HELP_EMAIL, INSTAGRAM_URL, SOCIAL_HANDLE, X_URL } from "@/lib/site";

export async function HelpView() {
  const t = await getTranslations("help");
  const footer = await getTranslations("footer");

  const cards = [
    {
      href: `mailto:${HELP_EMAIL}`,
      icon: <Mail className="h-5 w-5" aria-hidden />,
      title: t("emailTitle"),
      body: t("emailBody", { email: HELP_EMAIL }),
      action: HELP_EMAIL,
      blank: false,
    },
    {
      href: X_URL,
      icon: <XIcon className="h-5 w-5" />,
      title: t("xTitle"),
      body: t("xBody", { handle: SOCIAL_HANDLE }),
      action: `@${SOCIAL_HANDLE}`,
      blank: true,
    },
    {
      href: INSTAGRAM_URL,
      icon: <InstagramIcon className="h-5 w-5" />,
      title: t("instagramTitle"),
      body: t("instagramBody", { handle: SOCIAL_HANDLE }),
      action: `@${SOCIAL_HANDLE}`,
      blank: true,
    },
  ];

  const faqs = [
    { title: t("faq1Title"), body: t("faq1Body") },
    { title: t("faq2Title"), body: t("faq2Body") },
    { title: t("faq3Title"), body: t("faq3Body") },
    { title: t("faq4Title"), body: t("faq4Body") },
  ];

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("eyebrow")}</p>
      <h1 className="mt-3 break-words font-display text-4xl font-bold leading-tight sm:text-5xl sm:leading-none">
        {t("title")}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-muted">{t("intro")}</p>

      <ul className="mt-8 grid gap-3">
        {cards.map((card) => (
          <li key={card.href}>
            <a
              href={card.href}
              className="flex min-w-0 items-start gap-4 rounded-[1.5rem] border border-line bg-surface p-5 shadow-card transition hover:border-lime"
              {...(card.blank ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lime text-lime-ink">
                {card.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{card.title}</span>
                <span className="mt-1 block text-base text-muted">{card.body}</span>
                <span className="mt-2 block text-sm font-semibold text-kcal">{card.action}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>

      <section className="mt-12">
        <h2 className="font-display text-3xl font-bold leading-tight">{t("faqTitle")}</h2>
        <ul className="mt-5 grid gap-3">
          {faqs.map((item) => (
            <li key={item.title} className="rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
              <h3 className="font-semibold text-ink">{item.title}</h3>
              <p className="mt-2 text-base text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <nav className="mt-10 border-t border-line pt-6" aria-label={footer("legal")}>
        <p className="text-sm font-semibold text-ink">{footer("legal")}</p>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
          <li>
            <Link href="/terminos" className="text-sm font-semibold text-kcal underline-offset-4 hover:underline">
              {footer("terms")}
            </Link>
          </li>
          <li>
            <Link href="/privacidad" className="text-sm font-semibold text-kcal underline-offset-4 hover:underline">
              {footer("privacy")}
            </Link>
          </li>
          <li>
            <Link href="/cookies" className="text-sm font-semibold text-kcal underline-offset-4 hover:underline">
              {footer("cookies")}
            </Link>
          </li>
          <li>
            <Link href="/aviso-legal" className="text-sm font-semibold text-kcal underline-offset-4 hover:underline">
              {footer("notice")}
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
