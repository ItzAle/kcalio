const CHRISTMAS_TIME_ZONE = "Europe/Madrid";
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function formatISODate(now: Date) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function isValidTimeZone(value: string) {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function todayInTimeZone(timeZone: string, now = new Date()) {
  const zone = isValidTimeZone(timeZone) ? timeZone : "UTC";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseISODate(iso: string) {
  if (!ISO_DATE.test(iso)) return null;
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function addDaysISO(iso: string, days: number) {
  const date = parseISODate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + days);
  return formatISODate(date);
}

export function startOfWeekMonday(iso: string) {
  const date = parseISODate(iso);
  if (!date) return iso;
  const weekday = date.getDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDaysISO(iso, offset);
}

export function weekDaysMonday(iso: string) {
  const start = startOfWeekMonday(iso);
  return Array.from({ length: 7 }, (_, index) => addDaysISO(start, index));
}

function localeTag(locale: string) {
  return locale === "es" ? "es-ES" : "en";
}

export function formatWeekday(iso: string, locale: string, width: "long" | "short" = "long") {
  const date = parseISODate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat(localeTag(locale), { weekday: width }).format(date);
}

export function formatDayMonth(iso: string, locale: string) {
  const date = parseISODate(iso);
  if (!date) return iso;
  return new Intl.DateTimeFormat(localeTag(locale), { day: "numeric", month: "short" }).format(date);
}

export function formatWeekRange(start: string, end: string, locale: string) {
  const startDate = parseISODate(start);
  const endDate = parseISODate(end);
  if (!startDate || !endDate) return `${start} – ${end}`;
  const formatter = new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "short",
    year: startDate.getFullYear() === endDate.getFullYear() ? undefined : "numeric",
  });
  return `${formatter.format(startDate)} – ${formatter.format(endDate)}`;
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
