import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const dbReady =
    Boolean(process.env.DATABASE_URL) &&
    !process.env.DATABASE_URL?.includes("USER:PASSWORD");

  if (!dbReady) {
    return NextResponse.json({
      source: "UNAVAILABLE",
      stats: { total: 0, nationalHighways: 0, onlineAi: 0, hospitals: 0 },
      incidents: [],
    });
  }

  try {
    const [incidents, hospitalCount, totalCount, nhCount, aiCount] =
      await Promise.all([
        prisma.incident.findMany({
          orderBy: { createdAt: "desc" },
          take: 30,
          include: { receipt: true },
        }),
        prisma.hospital.count(),
        prisma.incident.count(),
        prisma.incident.count({ where: { isNationalHwy: true } }),
        prisma.incident.count({ where: { mode: "ONLINE_AI" } }),
      ]);

    const parsed = incidents.map((row) => {
      let tags: string[] = [];
      try {
        tags = JSON.parse(row.injuryTagsJson);
      } catch {
        tags = [];
      }
      return {
        id: row.id,
        createdAt: row.createdAt,
        mode: row.mode,
        language: row.language,
        highwayRef: row.highwayRef,
        isNationalHwy: row.isNationalHwy,
        recommendedCall: row.recommendedCall,
        locationLabel: row.locationLabel,
        selectedHospName: row.selectedHospName,
        injuryTags: tags,
        triageSummaryEn: row.triageSummaryEn,
        receiptCode: row.receipt?.receiptCode ?? null,
      };
    });

    return NextResponse.json({
      source: "NEON_POSTGRES",
      stats: {
        total: totalCount,
        nationalHighways: nhCount,
        onlineAi: aiCount,
        hospitals: hospitalCount,
      },
      incidents: parsed,
    });
  } catch (err) {
    console.error("/api/incidents error:", err);
    return NextResponse.json(
      { error: "Unable to load incident log." },
      { status: 500 }
    );
  }
}
