import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMyCbsAccounts } from "@/lib/cbs";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const accounts = await getMyCbsAccounts(user.id);
  return NextResponse.json({ accounts });
}
