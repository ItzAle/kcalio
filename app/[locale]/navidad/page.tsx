import { Suspense } from "react";
import { redirect } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { NavidadView } from "@/components/NavidadView";
import { requestChristmasSeason } from "@/lib/request-dates";

export default function NavidadPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <NavidadScreen />
    </Suspense>
  );
}

async function NavidadScreen() {
  const christmasOpen = await requestChristmasSeason();
  if (!christmasOpen) {
    const current = await rootLocale();
    redirect(`/${current}`);
  }
  return (
    <Protected>
      <NavidadView />
    </Protected>
  );
}
