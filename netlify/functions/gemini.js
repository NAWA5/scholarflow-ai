// Secure Netlify Function proxy for Gemini Helium (gemini-helium)
// Reads GEMINI_API_KEY from Netlify Environment Variables — never exposed to browsers.

const GEMINI_MODEL = "gemini-helium";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const ALLOWED_THINKING_LEVELS = new Set(["minimal", "low", "medium", "high", "xhigh"]);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export default async (req) => {
  if (req.method === "GET") {
    // Health-check endpoint used by the frontend to detect if Gemini Helium is configured
    const configured = Boolean(process.env.GEMINI_API_KEY);
    return jsonResponse({ ok: true, configured, model: GEMINI_MODEL });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method Not Allowed" }, 405);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(
      {
        error: "GEMINI_API_KEY is not configured in Netlify Environment Variables.",
        code: "MISSING_API_KEY"
      },
      503
    );
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const {
    prompt,
    systemInstruction,
    thinkingLevel = "medium",
    jsonMode = false,
    maxOutputTokens = 8192
  } = payload || {};

  if (!prompt || typeof prompt !== "string") {
    return jsonResponse({ error: "Missing required 'prompt' string." }, 400);
  }

  const level = ALLOWED_THINKING_LEVELS.has(thinkingLevel) ? thinkingLevel : "medium";
  const clampedMaxTokens = Math.min(Math.max(Number(maxOutputTokens) || 8192, 512), 65536);

  const generationConfig = {
    thinkingConfig: { thinkingLevel: level },
    maxOutputTokens: clampedMaxTokens
  };

  if (jsonMode) {
    generationConfig.responseMimeType = "application/json";
  }

  const body = {
    contents: [{ role: "user", parts: [{ text: prompt.slice(0, 350000) }] }],
    generationConfig
  };

  if (systemInstruction && typeof systemInstruction === "string") {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(body)
    });

    const data = await res.json();
    if (!res.ok) {
      return jsonResponse(
        {
          error: data?.error?.message || `Gemini API returned HTTP ${res.status}`,
          code: "UPSTREAM_ERROR"
        },
        res.status
      );
    }

    const text =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";

    return jsonResponse({
      text,
      model: GEMINI_MODEL,
      thinkingLevel: level,
      usage: data?.usageMetadata || null
    });
  } catch (err) {
    return jsonResponse(
      { error: err?.message || "Network error calling Gemini API.", code: "FETCH_ERROR" },
      502
    );
  }
};
