import { redirect } from "@/i18n/navigation";

export default async function GymPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/gym/exercises", locale });
}
