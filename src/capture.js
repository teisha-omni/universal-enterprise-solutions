
export async function onRequestPost({ request, env }) {
  const reply = (message, status) =>
    Response.json(
      { ok: false, error: message },
      { status, headers: { "Cache-Control": "no-store" } }
    );

  try {
    const url = new URL(request.url);

    if (request.headers.get("Origin") !== url.origin) {
      return reply("Forbidden", 403);
    }

    if (!env.DB || !env.TURNSTILE_SECRET_KEY) {
      return reply("Service unavailable", 503);
    }

    if (!(request.headers.get("Content-Type") || "")
      .toLowerCase().startsWith("application/json")) {
      return reply("Unsupported content type", 415);
    }

    const reader = request.body?.getReader();
    if (!reader) return reply("Missing request body", 400);

    const decoder = new TextDecoder();
    let raw = "";
    let size = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16000) {
        await reader.cancel();
        return reply("Request too large", 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();

    let d;
    try {
      d = JSON.parse(raw);
    } catch {
      return reply("Invalid request", 400);
    }

    if (!d || typeof d !== "object" || Array.isArray(d)) {
      return reply("Invalid request", 400);
    }

    const val = (key, max = 200) =>
      typeof d[key] === "string"
        ? d[key].trim().slice(0, max)
        : "";

    const email = typeof d.email === "string"
      ? d.email.trim().toLowerCase()
      : "";

    if (
      d.website ||
      d.consent !== "yes" ||
      !["lead", "subscriber"].includes(d.kind) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254
    ) {
      return reply("Invalid submission", 400);
    }

    if (
      d.kind === "lead" &&
      (!val("name") || !val("overview", 4000))
    ) {
      return reply("Required fields missing", 400);
    }

    // Cloudflare Turnstile verification
    const token = d.turnstileToken;

    if (
      typeof token !== "string" ||
      !token.trim() ||
      token.length > 2048
    ) {
      return reply("Security verification required", 400);
    }

    const verification = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token
    });

    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) verification.set("remoteip", ip);

    const verificationResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: verification
      }
    );

    if (!verificationResponse.ok) {
      return reply("Security service unavailable", 503);
    }

    const result = await verificationResponse.json();

    const allowedHosts = [
      "universalenterprisesolutions.com",
      "www.universalenterprisesolutions.com",
      "universal-enterprise-solutions.teisha.workers.dev"
    ];

    if (
      !result.success ||
      !allowedHosts.includes(result.hostname) ||
      result.hostname !== url.hostname
    ) {
      return reply("Security verification failed", 403);
    }

    // Marketing attribution
    const attribution = JSON.stringify(
      Object.fromEntries(
        [
          "utm_source",
          "utm_medium",
          "utm_campaign",
          "utm_content",
          "utm_term",
          "referrer"
        ].map(key => [key, val(key, 300)])
      )
    );

    // Newsletter subscriptions
    if (d.kind === "subscriber") {
      await env.DB.prepare(`
        INSERT INTO subscribers
        (email, interest, attribution, consent_version)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(email) DO NOTHING
      `).bind(
        email,
        val("interest"),
        attribution,
        "2026-12-draft"
      ).run();

    } else {

      // Business development leads
      await env.DB.prepare(`
        INSERT INTO leads
        (
          email, name, organization, phone,
          inquiry_type, location, budget,
          overview, attribution, consent_version
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        email,
        val("name"),
        val("organization"),
        val("phone"),
        val("type"),
        val("location"),
        val("budget"),
        val("overview", 4000),
        attribution,
        "2026-12-draft"
      ).run();
    }

    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch {
    return reply("Service temporarily unavailable", 503);
  }
}
