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
  "inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-lime px-4 text-base font-semibold text-lime-ink shadow-card transition hover:brightness-105 active:scale-[0.98]";

const buttonSecondary =
  "inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-4 text-base font-semibold text-ink transition hover:border-lime active:scale-[0.98]";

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
    <div className="overflow-x-hidden">
      <section className="landing-hero relative">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="rise">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("heroEyebrow")}</p>
            <h1 className="mt-4 max-w-xl font-display text-5xl font-bold leading-[0.92] tracking-tight sm:text-6xl lg:text-7xl">
              {t("heroTitle")}
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted">{t("heroSubtitle")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/registro" className={`${buttonPrimary} min-w-44`}>
                {t("heroPrimary")}
              </Link>
              <Link href="/login" className={`${buttonSecondary} min-w-44`}>
                {t("heroSecondary")}
              </Link>
            </div>
          </div>
          <div className="rise lg:justify-self-end">
            <HeroDemo />
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <LandingReveal>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("stepsEyebrow")}</p>
          <h2 className="mt-3 max-w-2xl font-display text-4xl font-bold leading-none sm:text-5xl">{t("stepsTitle")}</h2>
        </LandingReveal>
        <ol className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title}>
                <LandingReveal className="h-full">
                  <article className="flex h-full flex-col rounded-[1.5rem] border border-line bg-surface p-5 shadow-card">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-5xl font-bold leading-none text-lime">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <Icon className="h-5 w-5 text-lime" aria-hidden />
                    </div>
                    <h3 className="mt-5 font-display text-3xl font-bold leading-none">{step.title}</h3>
                    <p className="mt-3 text-base text-muted">{step.body}</p>
                  </article>
                </LandingReveal>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="border-y border-line bg-surface/60">
        <div className="mx-auto w-full max-w-6xl px-4 py-16">
          <LandingReveal>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime">{t("featuresEyebrow")}</p>
            <h2 className="mt-3 max-w-2xl font-display text-4xl font-bold leading-none sm:text-5xl">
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
                    className={`grid items-center gap-6 lg:grid-cols-2 ${reverse ? "lg:[&>*:first-child]:order-2" : ""}`}
                  >
                    <div>
                      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-lime text-lime-ink">
                        <Icon className="h-5 w-5" aria-hidden />
                      </span>
                      <h3 className="mt-4 font-display text-4xl font-bold leading-none">{feature.title}</h3>
                      <p className="mt-3 max-w-md text-base text-muted">{feature.body}</p>
                    </div>
                    {feature.demo}
                  </article>
                </LandingReveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <LandingReveal>
          <div className="rounded-[2rem] border border-line bg-surface px-6 py-10 text-center shadow-card sm:px-10">
            <h2 className="mx-auto max-w-2xl font-display text-4xl font-bold leading-none sm:text-5xl">{t("ctaTitle")}</h2>
            <p className="mx-auto mt-4 max-w-xl text-base text-muted">{t("ctaBody")}</p>
            <Link href="/registro" className={`${buttonPrimary} mt-8 min-w-48`}>
              {t("ctaButton")}
            </Link>
            <p className="mx-auto mt-4 max-w-lg text-sm text-muted">{t("ctaNote")}</p>
          </div>
        </LandingReveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-display text-2xl font-bold leading-none">{common("appName")}</p>
          <p className="text-sm text-muted">{t("footer")}</p>
        </div>
      </footer>
    </div>
  );
}
