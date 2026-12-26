import { io } from "next/cache";
import { formatISODate, isChristmasSeason } from "@/lib/dates";

export async function requestToday() {
  await io();
  return formatISODate(new Date());
}

export async function requestChristmasSeason() {
  await io();
  return isChristmasSeason(new Date());
}
