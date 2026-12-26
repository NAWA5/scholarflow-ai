// Netlify enforces this at the edge. Each review needs four requests.
export const config = {
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] }
};

const DEFAULT_MODEL = "gemini-flash-latest";
const MAX_BODY_BYTES = 1_500_000;

function reply(payload, status = 200) {
  return Response.json(payload, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(status === 405 ? { Allow: "GET, POST" } : {})
    }
  });
}

function fail(status, code, error) {
  return reply({ error, code }, status);
}

export default async function gemini(req) {
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const validModel = /^gemini-[a-z0-9._-]{1,100}$/i.test(model);
  const key = process.env.GEMINI_API_KEY?.trim();

  // Readiness only. Checking the local configuration should never send any data to Google.
  if (req.method === "GET") {
    return reply({ ok: true, configured: Boolean(key && validModel), model: validModel ? model : null });
  }
  if (req.method !== "POST") return fail(405, "METHOD_NOT_ALLOWED", "Use GET or POST.");
  if (!key) return fail(503, "MISSING_API_KEY", "Gemini is not configured.");
  if (!validModel) return fail(503, "INVALID_MODEL", "Invalid Gemini model configuration.");
  if (["cross-site", "same-site"].includes(req.headers.get("sec-fetch-site"))) {
    return fail(403, "INVALID_ORIGIN", "Same-origin requests only.");
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") || "")) {
    return fail(415, "UNSUPPORTED_MEDIA_TYPE", "Use application/json.");
  }

  const tooLarge = () => fail(413, "INPUT_TOO_LARGE", "Shorten the input and retry.");
  if (Number(req.headers.get("content-length")) > MAX_BODY_BYTES) return tooLarge();
  let payload;
  try {
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) return tooLarge();
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return fail(400, "INVALID_JSON", "Invalid JSON body.");
  }

  const { prompt, systemInstruction = "", jsonMode = false, maxOutputTokens = 8192 } = payload ?? {};
  if (typeof prompt !== "string" || !prompt.trim() || typeof systemInstruction !== "string" ||
      typeof jsonMode !== "boolean" || !Number.isInteger(maxOutputTokens) || maxOutputTokens < 1) {
    return fail(400, "INVALID_INPUT", "Invalid generation parameters.");
  }
  if (prompt.length > 350000 || systemInstruction.length > 8192) return tooLarge();

  // Thinking parameters vary across Flash generations. Use the model default.
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      maxOutputTokens: Math.min(maxOutputTokens, 16384),
      ...(jsonMode ? { responseMimeType: "application/json" } : {})
    }
  };
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify(body)
    });
    // Never relay provider errors or stack traces: they may contain confidential data.
    if (res.status === 429) return fail(429, "RATE_LIMIT", "Gemini quota reached. Try again later.");
    if (!res.ok) return fail(502, "UPSTREAM_ERROR", "Gemini request failed.");

    const data = await res.json();
    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === "MAX_TOKENS") {
      return fail(422, "INCOMPLETE_OUTPUT", "Output truncated. Try a shorter passage.");
    }
    if (data?.promptFeedback?.blockReason || (candidate?.finishReason && candidate.finishReason !== "STOP")) {
      return fail(422, "BLOCKED", "Gemini could not complete this request.");
    }
    const text = candidate?.content?.parts
      ?.filter(part => !part.thought && typeof part.text === "string")
      .map(part => part.text).join("");
    if (!text?.trim()) return fail(502, "EMPTY_OUTPUT", "Empty Gemini response.");
    if (jsonMode) {
      try { JSON.parse(text); }
      catch { return fail(502, "INVALID_OUTPUT", "Invalid JSON response from Gemini."); }
    }
    return reply({ text, model, usage: data.usageMetadata ?? null });
  } catch (error) {
    if (error.name === "TimeoutError") return fail(504, "TIMEOUT", "Gemini timed out.");
    return fail(502, "FETCH_ERROR", "Could not retrieve Gemini response.");
  }
}
