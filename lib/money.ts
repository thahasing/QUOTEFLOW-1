export type LineItem = { description: string; quantity: number; unit_price: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeTotals(items: LineItem[], taxRate: number) {
  const subtotal = round2(
    items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0)
  );
  const tax = round2((subtotal * (Number(taxRate) || 0)) / 100);
  return { subtotal, tax, total: round2(subtotal + tax) };
}

export function formatMoney(amount: number, currency = "INR") {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-IN")}`;
  }
}

export const CURRENCIES = ["INR", "USD", "SGD", "AED", "EUR", "GBP", "AUD"];
