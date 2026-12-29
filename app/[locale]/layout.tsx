import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Manrope } from "next/font/google";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TimeZoneCookie } from "@/components/TimeZoneCookie";
import { routing } from "@/i18n/routing";
import { getOptionalUser } from "@/lib/auth";
import { readEmailVerified } from "@/lib/email-verify";
import { requestChristmasSeason } from "@/lib/request-dates";
import { PRODUCTION_SITE_ORIGIN } from "@/lib/request-origin";

import "../globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return {
    metadataBase: new URL(PRODUCTION_SITE_ORIGIN),
    title: t("appName"),
    description: t("tagline"),
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className={`${manrope.variable} ${barlow.variable} h-full antialiased`}
    >
      <body className="flex min-h-full min-w-0 flex-col overflow-x-clip bg-background font-sans text-foreground">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <TimeZoneCookie />
          <Suspense>
            <ShellWithSession>{children}</ShellWithSession>
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

async function ShellWithSession({ children }: { children: React.ReactNode }) {
  const user = await getOptionalUser();
  const christmasOpen = await requestChristmasSeason();
  const emailVerified = user ? await readEmailVerified(user.id) : true;
  return (
    <AppShell
      signedIn={Boolean(user)}
      christmasOpen={christmasOpen}
      emailVerified={emailVerified}
      verifyEmail={user?.email ?? ""}
    >
      {children}
    </AppShell>
  );
}