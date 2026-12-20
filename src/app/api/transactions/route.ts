import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUserTransactions, parseAmountInput, parseDateOnly } from "@/lib/transactions";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = new URL(req.url).searchParams;
  const items = await getUserTransactions(user.id, {
    from: parseDateOnly(sp.get("from")),
    to: parseDateOnly(sp.get("to"), true),
    minPaisa: parseAmountInput(sp.get("minAmount")),
    maxPaisa: parseAmountInput(sp.get("maxAmount")),
    type: sp.get("type") ?? undefined,
    q: sp.get("q") ?? undefined,
  });
  return NextResponse.json({ items });
}
