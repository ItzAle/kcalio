import { CalendarDays, Link2, ShoppingCart, Sparkles, Users, Video } from "lucide-react";
import { getTranslations } from "next-intl/server";
import {
  AiDemo,
  CommunityDemo,
  HeroDemo,
  PlanDemo,
  ShoppingDemo,
  VideoDemo,
} from "@/components/LandingDemos";
import { LandingReveal } from "@/components/LandingReveal";
import { Link } from "@/i18n/navigation";

const buttonPrimary =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-lime px-4 py-2.5 text-center text-base font-semibold leading-tight text-lime-ink shadow-card transition hover:brightness-105 active:scale-[0.98] sm:w-auto";

export async function LandingView() {
  const t = await getTranslations("landing");
  const common = await getTranslations("common");

  const steps = [
    { title: t("step1Title"), body: t("step1Body"), icon: Video },
    { title: t("step2Title"), body: t("step2Body"), icon: Sparkles },
    { title: t("step3Title"), body: t("step3Body"), icon: ShoppingCart },
    { title: t("step4Title"), body: t("step4Body"), icon: CalendarDays },
  ];

  const features = [
    { title: t("videoTitle"), body: t("videoBody"), demo: <VideoDemo />, icon: Link2 },
    { title: t("aiTitle"), body: t("aiBody"), demo: <AiDemo />, icon: Sparkles },
    { title: t("shopTitle"), body: t("shopBody"), demo: <ShoppingDemo />, icon: ShoppingCart },
    { title: t("planTitle"), body: t("planBody"), demo: <PlanDemo />, icon: CalendarDays },
    { title: t("communityTitle"), body: t("communityBody"), demo: <CommunityDemo />, icon: Users },
  ];

  return (
    <div className="min-w-0 overflow-x-clip">
      <section className="landing-hero relative">
        <div className="mx-auto grid w-full min-w-0 max-w-6xl items-center gap-8 px-3 py-10 sm:gap-10 sm:px-4 sm:py-12 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="rise min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("heroEyebrow")}</p>
            <h1 className="mt-4 max-w-xl break-words font-display text-4xl font-bold leading-[0.95] tracking-tight sm:text-6xl sm:leading-[0.92] lg:text-7xl">
              {t("heroTitle")}
            </h1>
            <p className="mt-5 max-w-lg text-base text-muted sm:text-lg">{t("heroSubtitle")}</p>
            <div className="mt-8 flex flex-col items-start gap-3">
              <Link href="/registro" className={`${buttonPrimary} sm:min-w-44`}>
                {t("heroPrimary")}
              </Link>
              <Link href="/login" className="text-base font-semibold text-ink underline-offset-4 hover:underline">
                {t("heroSecondary")}
              </Link>
            </div>
          </div>
          <div className="rise min-w-0 lg:justify-self-end">
            <HeroDemo />
          </div>
        </div>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-6xl px-3 py-12 sm:px-4 sm:py-16">
        <LandingReveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("stepsEyebrow")}</p>
          <h2 className="mt-3 max-w-2xl break-words font-display text-3xl font-bold leading-tight sm:text-5xl sm:leading-none">
            {t("stepsTitle")}
          </h2>
        </LandingReveal>
        <ol className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="min-w-0">
                <LandingReveal className="h-full">
                  <article className="flex h-full min-w-0 flex-col rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-5xl font-bold leading-none text-lime">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Icon className="h-5 w-5 text-lime" aria-hidden />
                    </div>
                    <h3 className="mt-5 break-words font-display text-3xl font-bold leading-tight">{step.title}</h3>
                    <p className="mt-3 text-base text-muted">{step.body}</p>
                  </article>
                </LandingReveal>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="border-y border-line bg-surface/60">
        <div className="mx-auto w-full min-w-0 max-w-6xl px-3 py-12 sm:px-4 sm:py-16">
          <LandingReveal>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("featuresEyebrow")}</p>
            <h2 className="mt-3 max-w-2xl break-words font-display text-3xl font-bold leading-tight sm:text-5xl sm:leading-none">
              {t("featuresTitle")}
            </h2>
          </LandingReveal>
          <div className="mt-10 grid gap-8">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              const reverse = index % 2 === 1;
              return (
                <LandingReveal key={feature.title}>
                  <article
                    className={`grid min-w-0 items-center gap-6 lg:grid-cols-2 ${reverse ? "lg:[&>*:first-child]:order-2" : ""}`}
                  >
                    <div className="min-w-0">
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-lime text-lime-ink">
                        <Icon className="h-5 w-5" aria-hidden />
                      </span>
                      <h3 className="mt-4 break-words font-display text-3xl font-bold leading-tight sm:text-4xl sm:leading-none">
                        {feature.title}
                      </h3>
                      <p className="mt-3 max-w-md text-base text-muted">{feature.body}</p>
                    </div>
                    <div className="min-w-0">{feature.demo}</div>
                  </article>
                </LandingReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-6xl px-3 py-12 sm:px-4 sm:py-16">
        <LandingReveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("trustEyebrow")}</p>
          <h2 className="mt-3 max-w-2xl break-words font-display text-3xl font-bold leading-tight sm:text-4xl sm:leading-none">
            {t("trustTitle")}
          </h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-3">
            <li className="rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
              <p className="font-semibold text-ink">{t("trust1Title")}</p>
              <p className="mt-2 text-base text-muted">{t("trust1Body")}</p>
            </li>
            <li className="rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
              <p className="font-semibold text-ink">{t("trust2Title")}</p>
              <p className="mt-2 text-base text-muted">{t("trust2Body")}</p>
            </li>
            <li className="rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
              <p className="font-semibold text-ink">{t("trust3Title")}</p>
              <p className="mt-2 text-base text-muted">{t("trust3Body")}</p>
            </li>
          </ul>
        </LandingReveal>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-6xl px-3 py-12 sm:px-4 sm:py-16">
        <LandingReveal>
          <div className="rounded-[2rem] border border-line bg-surface px-4 py-8 text-center shadow-card sm:px-10 sm:py-10">
            <h2 className="mx-auto max-w-2xl break-words font-display text-3xl font-bold leading-tight sm:text-5xl sm:leading-none">
              {t("ctaTitle")}
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-muted">{t("ctaBody")}</p>
            <Link href="/registro" className={`${buttonPrimary} mt-8 sm:min-w-48`}>
              {t("ctaButton")}
            </Link>
            <p className="mx-auto mt-4 max-w-xl text-sm text-muted">{t("ctaNote")}</p>
          </div>
        </LandingReveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-2 px-3 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <p className="font-display text-2xl font-bold leading-none">{common("appName")}</p>
          <p className="text-sm text-muted">{t("footer")}</p>
        </div>
      </footer>
    </div>
  );
}
