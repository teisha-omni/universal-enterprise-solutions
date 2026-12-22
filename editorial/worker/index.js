import calendar from "./calendar.js";

const from = "UES Insights <insights@universalenterprisesolutions.com>";
const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
async function hash(value) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function research(now, request = fetch) {
  const since = new Date(now.getTime() - 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const url = new URL("https://www.federalregister.gov/api/v1/documents.json");
  url.search = new URLSearchParams({
    "conditions[term]": '"Federal Acquisition Regulation"',
    "conditions[publication_date][gte]": since,
    order: "newest",
    per_page: "10",
  });
  const response = await request(url);
  if (!response.ok) throw Error("Federal Register unavailable");
  const sources = (await response.json()).results
    .filter(
      (r) =>
        typeof r.title === "string" &&
        r.title.trim() &&
        /^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(
          r.html_url,
        ) &&
        /^\d{4}-\d\d-\d\d$/.test(r.publication_date) &&
        r.publication_date >= since &&
        r.publication_date <= now.toISOString().slice(0, 10),
    )
    .slice(0, 3)
    .map((r) => [r.publication_date, r.title, r.html_url]);
  if (!sources.length) throw Error("No recent verifiable notices");
  const [topic, ...fields] = calendar[now.getUTCMonth()];
  return {
    fields: [now.toISOString().slice(0, 7) + " / " + topic, ...fields],
    sources,
  };
}
function render(copy, address, link) {
  const [edition, subject, preview, title, intro, ...sections] =
    copy.fields.map(escape);
  const labels = [
    "Contracting",
    "Compliance",
    "Project delivery",
    "This month",
  ];
  const items = copy.sources
    .map(
      ([date, name, url]) =>
        `<p>${escape(date)} · <a href="${escape(url)}">${escape(name)}</a></p>`,
    )
    .join("");
  return `<div style="max-width:620px;margin:auto;font:17px/1.55 Arial;color:#142b45">
  <div style="display:none">${preview}</div>
  <div style="background:#11283f;color:white;padding:24px;border-top:5px solid #cfac68;font:30px Georgia">UES Insights<br><small style="font:14px Arial;color:#ecd095">${edition}</small></div>
  <h1 style="font:34px Georgia">${title}</h1><p>${intro}</p>
  ${sections.map((text, i) => `<h2 style="font:24px Georgia">${labels[i]}</h2><p>${text}</p>`).join("")}
  <h2>Federal Register reading list</h2>${items}
  <hr>Universal Enterprise Solutions, LLC · ${escape(address)}<br>
  ${link ? '<a href="' + link + '">Unsubscribe</a>' : "Preview only · Personal unsubscribe link added at delivery"}</div>`;
}
async function send(env, key, message) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ from, ...message }),
  });
  if (!res.ok) throw Error("Resend rejected request " + res.status);
  const { id } = await res.json();
  if (!id) throw Error("Missing provider receipt");
  return id;
}
const eligible =
  "status='Confirmed' AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL AND unsubscribe_token_hash IS NOT NULL";
export async function run(
  env,
  now = new Date(),
  mail = send,
  lookup = research,
) {
  if (!["review", "delivery"].includes(env.MODE)) return;
  const { DB, ADDRESS, REVIEWER, ORIGIN } = env;
  if (
    !ADDRESS?.trim() ||
    !env.RESEND_API_KEY ||
    !/^[\w.+-]+@[\w.-]+$/.test(REVIEWER) ||
    !/^https:\/\/ues-insights-review\.[a-z0-9-]+\.workers\.dev$/.test(ORIGIN)
  )
    throw Error("Missing review settings");
  const current = now.toISOString().slice(0, 7);
  const sql = (q, ...args) => DB.prepare(q).bind(...args);
  const unfinished =
    env.MODE === "delivery" && env.APPROVED_DIGEST
      ? await sql(
          "SELECT month FROM insights_issues WHERE approved=? AND report IS NULL",
          env.APPROVED_DIGEST,
        ).first()
      : null;
  const month = unfinished?.month ?? current;
  const issue = () =>
    sql("SELECT * FROM insights_issues WHERE month=?", month).first();
  let row = await issue();
  if (!row) {
    const draft = await lookup(now);
    await sql(
      "INSERT OR IGNORE INTO insights_issues(month,copy) VALUES(?,?)",
      month,
      JSON.stringify(draft),
    ).run();
    row = await issue();
  }
  const copy = JSON.parse(row.copy);
  if (
    copy.fields.length !== 9 ||
    copy.fields.some((v) => typeof v !== "string" || !v.trim()) ||
    !copy.sources.length ||
    copy.sources.some(
      ([, , url]) =>
        !/^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(url),
    )
  )
    throw Error("Invalid draft");
  const subject = copy.fields[1];
  const html = render(copy, ADDRESS, null);
  const digest = await hash(
    JSON.stringify([month, from, subject, html, ORIGIN, REVIEWER]),
  );
  if (row.approved && row.approved !== digest)
    throw Error("Released issue changed");
  if (row.preview !== digest) {
    await mail(env, "review-" + digest, {
      to: [REVIEWER],
      subject: "[Review only] " + subject,
      html:
        html +
        "<p>Check each source and the mailing address. Approval reference</p><code>" +
        digest +
        "</code>",
    });
    await sql(
      "UPDATE insights_issues SET preview=? WHERE month=? AND copy=?",
      digest,
      month,
      row.copy,
    ).run();
    return;
  }
  if (row.report) return;
  if (env.MODE !== "delivery" || env.APPROVED_DIGEST !== digest) return;
  if (!row.approved) {
    await DB.batch([
      sql(
        "UPDATE insights_issues SET approved=? WHERE month=? AND copy=? AND preview=? AND approved IS NULL",
        digest,
        month,
        row.copy,
        digest,
      ),
      sql(
        `INSERT OR IGNORE INTO insights_delivery(month,subscriber,generation,token,state)
        SELECT ?,id,unsubscribe_token_hash,lower(hex(randomblob(32))),'pending' FROM subscribers
        WHERE ${eligible} AND EXISTS(SELECT 1 FROM insights_issues WHERE month=? AND approved=?)`,
        month,
        month,
        digest,
      ),
    ]);
    if ((await issue()).approved !== digest) return;
  }
  const { results } = await sql(
    "SELECT subscriber FROM insights_delivery WHERE month=? AND state='pending' LIMIT 10",
    month,
  ).all();
  for (const { subscriber: id } of results) {
    const claim = await sql(
      `UPDATE insights_delivery SET state='reserved' WHERE month=? AND subscriber=? AND state='pending' RETURNING token,generation`,
      month,
      id,
    ).first();
    if (!claim) continue;
    const update = (state, provider = null) =>
      sql(
        "UPDATE insights_delivery SET state=?,provider=? WHERE month=? AND subscriber=?",
        state,
        provider,
        month,
        id,
      ).run();
    const recipient = await sql(
      `SELECT email FROM subscribers WHERE id=? AND unsubscribe_token_hash=? AND ${eligible}`,
      id,
      claim.generation,
    ).first();
    if (!recipient) {
      await update("skipped");
      continue;
    }
    const token =
      crypto.randomUUID().replaceAll("-", "") +
      crypto.randomUUID().replaceAll("-", "");
    await sql(
      "UPDATE insights_delivery SET token=? WHERE month=? AND subscriber=?",
      await hash(token),
      month,
      id,
    ).run();
    const link = ORIGIN + "/unsubscribe/" + token;
    const receipt = await mail(env, "issue-" + month + "-" + id, {
      to: [recipient.email],
      subject,
      html: render(copy, ADDRESS, link),
      headers: {
        "List-Unsubscribe": "<" + link + ">",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    });
    await update("accepted", receipt);
    if (mail === send) await new Promise((resolve) => setTimeout(resolve, 650));
  }
  if (results.length) return;
  const receipts = (
    await sql(
      "SELECT subscriber,provider FROM insights_delivery WHERE month=? AND state='accepted' LIMIT 10",
      month,
    ).all()
  ).results;
  for (const r of receipts) {
    const res = await fetch(
      "https://api.resend.com/emails/" + encodeURIComponent(r.provider),
      { headers: { Authorization: "Bearer " + env.RESEND_API_KEY } },
    );
    if (!res.ok) throw Error("Status lookup failed");
    const event = (await res.json()).last_event;
    const state = [
      "sent",
      "delivered",
      "delivery_delayed",
      "complained",
      "bounced",
      "opened",
      "clicked",
      "failed",
      "suppressed",
    ].includes(event)
      ? event
      : "unknown";
    await sql(
      "UPDATE insights_delivery SET state=? WHERE month=? AND subscriber=? AND state='accepted'",
      state,
      month,
      r.subscriber,
    ).run();
    await new Promise((resolve) => setTimeout(resolve, 650));
  }
  const counts = (
    await sql(
      "SELECT state,count(*) AS n FROM insights_delivery WHERE month=? GROUP BY state",
      month,
    ).all()
  ).results;
  if (counts.some((c) => ["pending", "accepted"].includes(c.state))) return;
  const summary =
    counts.map((c) => c.state + " " + c.n).join(", ") ||
    "No confirmed subscribers";
  await mail(env, "report-" + digest, {
    to: [REVIEWER],
    subject: "UES Insights dispatch " + month,
    text:
      summary +
      "\nReserved requires manual reconciliation. Counts reflect the latest provider event at polling time. Opens and clicks depend on existing tracking settings.",
  });
  await sql(
    "UPDATE insights_issues SET report=? WHERE month=?",
    summary,
    month,
  ).run();
}
export default {
  scheduled(event, env) {
    return run(env, new Date(event.scheduledTime));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const match = url.pathname.match(/^\/unsubscribe\/([a-f0-9]{64})$/);
    if (!match || url.origin !== env.ORIGIN)
      return new Response("Missing", { status: 404 });
    const headers = {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
    };
    if (req.method === "GET")
      return new Response(
        '<title>UES Insights</title><form method="post"><button>Unsubscribe from UES Insights</button></form>',
        { headers },
      );
    if (req.method !== "POST")
      return new Response("Method not allowed", { status: 405 });
    await env.DB.prepare(
      `UPDATE subscribers SET status='Unsubscribed',unsubscribed_at=CURRENT_TIMESTAMP
      WHERE status='Confirmed' AND EXISTS(SELECT 1 FROM insights_delivery WHERE token=? AND subscriber=subscribers.id AND generation=subscribers.unsubscribe_token_hash)`,
    )
      .bind(await hash(match[1]))
      .run();
    return new Response("Unsubscribe request processed.", { headers });
  },
};
