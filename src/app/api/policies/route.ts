import { NextResponse } from "next/server";
import { POLICY_DOCS } from "@/lib/offlineData";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const dbReady =
    Boolean(process.env.DATABASE_URL) &&
    !process.env.DATABASE_URL?.includes("USER:PASSWORD");

  if (dbReady) {
    try {
      const rows = await prisma.policyDoc.findMany();
      if (rows.length > 0) {
        return NextResponse.json({
          source: "NEON_POSTGRES",
          docs: rows,
        });
      }
    } catch {
      // Fallback below
    }
  }

  return NextResponse.json({
    source: "OFFLINE_CACHE",
    docs: POLICY_DOCS,
  });
}
