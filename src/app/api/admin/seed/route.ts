import { NextResponse } from "next/server";
import { seedDemoData } from "@/lib/seed";
export async function GET() {
  const r = await seedDemoData();
  return NextResponse.json(r);
}
export async function POST() {
  const r = await seedDemoData();
  return NextResponse.json(r);
}