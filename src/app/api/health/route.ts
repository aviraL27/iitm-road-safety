import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const hasDatabaseUrl =
    Boolean(process.env.DATABASE_URL) &&
    !process.env.DATABASE_URL?.includes("USER:PASSWORD");
  const hasGroqKey =
    Boolean(process.env.GROQ_API_KEY) &&
    process.env.GROQ_API_KEY !== "gsk_your_groq_api_key_here";

  let dbConnected = false;
  let hospitalCount = 0;

  if (hasDatabaseUrl) {
    try {
      hospitalCount = await prisma.hospital.count();
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
  }

  return NextResponse.json({
    ok: true,
    hasDatabaseUrl,
    dbConnected,
    hospitalCount,
    hasGroqKey,
    model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
  });
}
