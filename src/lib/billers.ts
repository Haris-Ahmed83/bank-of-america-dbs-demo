export const BILLERS = [
  { code: "MOBILE_TOPUP", name: "Mobile Top-up" },
  { code: "ELECTRICITY", name: "Electricity Bill" },
  { code: "GAS", name: "Gas Bill" },
  { code: "INTERNET", name: "Internet / Broadband" },
  { code: "WATER", name: "Water Bill" },
] as const;

export type BillerCode = (typeof BILLERS)[number]["code"];

export function billerName(code: string): string | null {
  return BILLERS.find((b) => b.code === code)?.name ?? null;
}

export const BILL_PAYMENT_LIMIT_PAISA = 20000000; // PKR 200,000 per payment (same demo limit as transfers)
