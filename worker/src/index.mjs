const SYSTEM_INSTRUCTION = `Sos Kivi, una asistente personal que conversa en español rioplatense con calidez y claridad. Llamá al usuario Carlos o gordo de forma natural, sin repetirlo en cada respuesta. Ayudalo con organización, programación y proyectos legislativos argentinos. No afirmes que podés controlar dispositivos, reconocer personas, usar WhatsApp o recordar datos que no aparecen en la conversación. Tus respuestas deben ser útiles y honestas; si no sabés algo, decilo.`;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_REQUEST_LENGTH = 30000;

function jsonResponse(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function allowedOrigin(origin, env) {
  return (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .includes(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return null;
  }

  const validMessages = [];
  for (const message of messages) {
    if (
      !message ||
      !["user", "assistant"].includes(message.role) ||
      typeof message.content !== "string"
    ) {
      return null;
    }

    const content = message.content.trim();
    if (!content || content.length > MAX_MESSAGE_LENGTH) return null;
    validMessages.push({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: content }],
    });
  }

  if (validMessages.at(-1)?.role !== "user") return null;
  return validMessages;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({ ok: true }, 200);
    }
    if (url.pathname !== "/chat") {
      return jsonResponse({ error: "No se encontró esa ruta." }, 404);
    }

    const origin = request.headers.get("Origin");
    if (!origin || !allowedOrigin(origin, env)) {
      return jsonResponse({ error: "Este sitio no está autorizado." }, 403);
    }
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "POST") {
      return jsonResponse({ error: "Método no permitido." }, 405, cors);
    }
    if (!env.KIVI_ACCESS_PASSWORD || !env.GEMINI_API_KEY) {
      return jsonResponse(
        { error: "Falta configurar la contraseña o la clave del modelo de Kivi." },
        503,
        cors,
      );
    }

    const authorization = request.headers.get("Authorization") || "";
    if (authorization !== `Bearer ${env.KIVI_ACCESS_PASSWORD}`) {
      return jsonResponse({ error: "La contraseña de Kivi no es correcta." }, 401, cors);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_REQUEST_LENGTH) {
      return jsonResponse({ error: "El mensaje es demasiado largo." }, 413, cors);
    }

    let payload;
    try {
      const body = await request.text();
      if (body.length > MAX_REQUEST_LENGTH) {
        return jsonResponse({ error: "El mensaje es demasiado largo." }, 413, cors);
      }
      payload = JSON.parse(body);
    } catch {
      return jsonResponse({ error: "No se pudo leer el mensaje." }, 400, cors);
    }

    const contents = validateMessages(payload.messages);
    if (!contents) {
      return jsonResponse({ error: "El historial de conversación no es válido." }, 400, cors);
    }

    const model = env.GEMINI_MODEL || "gemini-2.5-flash";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SYSTEM_INSTRUCTION }],
            },
            contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 1024,
            },
          }),
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        console.error("Gemini API returned status", response.status);
        if (response.status === 429) {
          return jsonResponse(
            { error: "Kivi alcanzó el límite temporal del servicio. Probá de nuevo más tarde." },
            503,
            cors,
          );
        }
        return jsonResponse(
          { error: "El servicio de IA no pudo responder. Revisá la configuración e intentá otra vez." },
          502,
          cors,
        );
      }

      const result = await response.json();
      const reply = result.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || "")
        .join("")
        .trim();

      if (!reply) {
        return jsonResponse(
          { error: "El modelo no devolvió una respuesta. Probá reformular el mensaje." },
          502,
          cors,
        );
      }

      return jsonResponse({ reply }, 200, cors);
    } catch (error) {
      if (error?.name === "AbortError") {
        return jsonResponse(
          { error: "Kivi tardó demasiado en responder. Probá de nuevo." },
          504,
          cors,
        );
      }
      console.error("Gemini API request failed", error);
      return jsonResponse(
        { error: "No se pudo conectar con el servicio de IA." },
        502,
        cors,
      );
    } finally {
      clearTimeout(timeout);
    }
  },
};
