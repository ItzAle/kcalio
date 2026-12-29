import { cookies } from "next/headers";
import { io } from "next/cache";
import { isChristmasSeason, isValidTimeZone, todayInTimeZone } from "@/lib/dates";

export async function requestTimeZone() {
  await io();
  const jar = await cookies();
  const raw = jar.get("fatfit-tz")?.value ?? "";
  try {
    const decoded = decodeURIComponent(raw);
    return isValidTimeZone(decoded) ? decoded : "UTC";
  } catch {
    return "UTC";
  }
}

export async function requestToday() {
  const timeZone = await requestTimeZone();
  return todayInTimeZone(timeZone);
}

export async function requestChristmasSeason() {
  await io();
  return isChristmasSeason(new Date());
}
