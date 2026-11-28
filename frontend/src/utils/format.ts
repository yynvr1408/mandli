export function formatINR(paise: number | null | undefined): string {
  const safe = Number.isFinite(Number(paise)) ? Number(paise) : 0;
  const rupees = safe / 100;
  const hasFraction = Math.abs(safe % 100) !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function intentLabel(intent: string): string {
  const labels: Record<string, string> = {
    sale: "Cash / UPI Sale",
    purchase: "Stock Purchase",
    credit_sale: "Credit Sale (Udhaar)",
    repayment: "Credit Repayment",
    expense: "Business Expense",
    correction: "Transaction Revision",
    create_reminder: "Reminder Draft",
    learn_alias: "Learn Local Dialect",
    update_item_price: "Update Item Price",
    reversal: "Reversal Entry",
    adjustment: "Stock Adjustment",
  };
  return labels[intent] || intent.replace(/_/g, " ");
}
