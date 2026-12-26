import { io } from "next/cache";

const CHRISTMAS_TIME_ZONE = "Europe/Madrid";

export function formatISODate(now: Date) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function madridMonthDay(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CHRISTMAS_TIME_ZONE,
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return { month, day };
}

export function isChristmasSeason(now: Date) {
  const { month, day } = madridMonthDay(now);
  if (!Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (month === 11) return day >= 20;
  if (month === 12) return true;
  return month === 1 && day <= 7;
}

export async function requestToday() {
  await io();
  return formatISODate(new Date());
}

export async function requestChristmasSeason() {
  await io();
  return isChristmasSeason(new Date());
}
