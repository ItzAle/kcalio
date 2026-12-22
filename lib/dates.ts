import { io } from "next/cache";

export function formatISODate(now: Date) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export async function requestToday() {
  await io();
  return formatISODate(new Date());
}
