export type RevenueRow = { currency: string; amount: number; orders: number };
type Order = { status?: unknown; amount?: { currency?: unknown; amount?: unknown } | null };

// Summarize only the supplied fulfilled order records. Never mix currencies,
// invent an exchange rate, or silently treat malformed amounts as zero.
export function summarizeFulfilledOrders(orders: readonly Order[]): { rows: RevenueRow[]; excluded: number } {
  const currencies = new Map<string, RevenueRow>();
  let excluded = 0;
  for (const order of orders) {
    if (order.status !== "fulfilled") continue;
    const currency = typeof order.amount?.currency === "string" ? order.amount.currency.trim().toUpperCase() : "";
    const amount = order.amount?.amount;
    if (!/^[A-Z]{3}$/.test(currency) || typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
      excluded++;
      continue;
    }
    const total = currencies.get(currency) ?? { currency, amount: 0, orders: 0 };
    total.amount += amount;
    total.orders++;
    currencies.set(currency, total);
  }
  return { rows: [...currencies.values()].sort((a,b) => a.currency.localeCompare(b.currency)), excluded };
}

export function metricValue(value: number | undefined, loading: boolean): string {
  if (loading) return "…";
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString() : "—";
}
