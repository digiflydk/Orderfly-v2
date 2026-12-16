export function formatDKK(value: number | null): string {
  if (value == null) return "";
  try {
    return new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK", maximumFractionDigits: 0 }).format(
      value
    );
  } catch {
    return `${Math.round(value)} kr`;
  }
}
