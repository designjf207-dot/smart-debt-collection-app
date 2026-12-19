export const numberFormat = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 0 });
export const decimalFormat = new Intl.NumberFormat("ar-SA", { maximumFractionDigits: 2 });

export function money(value: number, compact = false) {
  if (compact && Math.abs(value) >= 1000) {
    return `${new Intl.NumberFormat("ar-SA", { notation: "compact", maximumFractionDigits: 1 }).format(value)} ر.س`;
  }
  return `${decimalFormat.format(value)} ر.س`;
}

export function shortDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00` : value) : value;
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function dayMonth(value: string | Date) {
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T12:00:00` : value) : value;
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory", { day: "numeric", month: "short" }).format(date);
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function downloadFile(name: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF", content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}
