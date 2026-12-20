import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || apiKey === "gsk_your_groq_api_key_here") {
    return NextResponse.json(
      { error: "GROQ_API_KEY is not configured for voice transcription." },
      { status: 503 }
    );
  }

  try {
    const incoming = await req.formData();
    const audio = incoming.get("audio");
    const langHint = String(incoming.get("lang") || "").trim();

    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json(
        { error: "No audio clip received." },
        { status: 400 }
      );
    }

    // Cap at 10 MB for safety
    if (audio.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Audio clip is too large (max 10 MB)." },
        { status: 400 }
      );
    }

    const rawType = (audio.type || "audio/webm").split(";")[0].trim();
    const ext = rawType.includes("mp4") || rawType.includes("m4a")
      ? "m4a"
      : rawType.includes("ogg")
        ? "ogg"
        : rawType.includes("wav")
          ? "wav"
          : "webm";
    const buffer = await audio.arrayBuffer();
    const cleanBlob = new Blob([buffer], { type: rawType || "audio/webm" });

    const forward = new FormData();
    forward.append("file", cleanBlob, `crash.${ext}`);
    forward.append("model", "whisper-large-v3-turbo");
    forward.append("response_format", "json");
    if (["hi", "en", "ta"].includes(langHint)) {
      forward.append("language", langHint);
    }
    forward.append(
      "prompt",
      "Indian road crash emergency speech in Hindi, Hinglish, English, Odia, or Tamil. Common words: NH-48, NH-16, bike accident, car crash, khoon, behosh, helmet, trapped, ambulance."
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let groqRes: Response;
    try {
      groqRes = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
          body: forward,
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timer);
    }

    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => "");
      console.error("Groq Whisper error:", groqRes.status, errText);
      return NextResponse.json(
        { error: "Voice transcription failed. Please try again or tap icons." },
        { status: 502 }
      );
    }

    const data = (await groqRes.json()) as { text?: string };
    const text = (data.text ?? "").trim();

    if (!text) {
      return NextResponse.json(
        { error: "Could not hear speech clearly. Try again or tap icons." },
        { status: 422 }
      );
    }

    return NextResponse.json({ text, model: "whisper-large-v3-turbo" });
  } catch (err) {
    console.error("/api/transcribe error:", err);
    return NextResponse.json(
      { error: "Unable to process audio clip." },
      { status: 500 }
    );
  }
}
