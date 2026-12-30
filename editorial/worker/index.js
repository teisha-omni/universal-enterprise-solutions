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
function layout(fields, headings, resources, closing) {
  const [edition,,preview,title,intro,...sections] = fields;
  const serif = "Georgia, 'Times New Roman', serif";
  const sans = "'Trebuchet MS', 'Segoe UI', Arial, sans-serif";
  return `<table role="presentation" bgcolor="#ffffff" width="100%" cellpadding="0" cellspacing="0" style="background-color:#ffffff;color:#282e35;max-width:640px;margin:auto;table-layout:fixed;overflow-wrap:anywhere;color-scheme:only light">
  <tr><td bgcolor="#10283e" style="background-color:#10283e;padding:26px 7%;border-top:5px solid #c29954;color:#ffffff">
    <div style="display:none">${preview}</div>
    <div style="font-size:0"><img src="https://universalenterprisesolutions.com/emblem-v1-228.png" alt="" width="56" height="56" style="vertical-align:middle;margin-right:12px;background-color:#ffffff;border-radius:4px"><span style="display:inline-block;vertical-align:middle;font:bold 30px/1.15 ${serif};letter-spacing:-1px">UES <i style="font:italic 34px/1.15 ${serif};color:#f1cf8f">Insights</i></span></div>
    <div style="margin-top:14px;font:bold 12px/1.6 ${sans};text-transform:uppercase;letter-spacing:1.6px">${edition}</div>
  </td></tr>
  <tr><td bgcolor="#ffffff" style="background-color:#ffffff;color:#282e35;padding:30px 7%;font:17px/1.65 ${sans}">
    <h1 style="color:#132d42;font:bold 37px/1.09 ${serif};letter-spacing:-1px;margin:0 0 18px">${title}</h1>
    <p style="font:italic 21px/1.48 ${serif};margin:0 0 24px;color:#394854">${intro}</p>
    ${sections.slice(0,3).map((text,i)=>{
      const split=text.indexOf(" | ")
      const heading=split>0?text.slice(0,split):headings[i]
      const body=split>0?text.slice(split+3):text
      return `<h2 style="border-top:1px solid #dfd4bf;padding-top:16px;margin:24px 0 6px;font:bold 24px/1.22 ${serif};color:#132d42"><i style="color:#886026;font-weight:normal">0${i+1}</i> &nbsp;${heading}</h2><p style="margin:0">${body}</p>`
    }).join("")}
    <div style="background-color:#faf4e8;color:#302b24;border-left:4px solid #b78c46;padding:18px;margin:26px 0"><strong style="display:block;letter-spacing:1.4px;text-transform:uppercase;font:bold 13px/1.5 ${sans};color:#74501b">${headings[3]}</strong>${sections[3].split(" | ").map(item=>`<div style="margin-top:8px">✓ &nbsp;${item}</div>`).join("")}</div>
    ${resources}
    <div style="border-top:2px solid #bd9656;margin-top:28px;padding-top:18px">
      <h2 style="font:italic 26px/1.35 Georgia,serif;color:#142e44;margin:0">About Teisha</h2>
      <p style="margin:8px 0 12px;font-size:16px;line-height:1.55;color:#282e35">Teisha M. Mechetti is the founder and principal consultant of Universal Enterprise Solutions. She specializes in business and management consulting, helping organizations improve operations, secure grant funding and navigate regulatory requirements. In workforce development, she has built employer partnerships and designed hands-on training and paid work experience programs.</p>
      <a href="https://teishamechetti.com/" style="font:bold 15px/1.7 Arial,sans-serif;color:#175476;text-decoration:underline">Visit teishamechetti.com →</a>
    </div>
  </td></tr>
  <tr><td bgcolor="#f1f3f4" style="background-color:#f1f3f4;color:#364651;padding:20px 7%;font:14px/1.6 ${sans}">${closing}</td></tr></table>`;
}
function render(copy,address,link){
  const sources=copy.sources.map(([date,name,url])=>
    `<p>${escape(date)} · <a style="color:#175476" href="${escape(url)}">${escape(name)}</a></p>`).join("")
  const footer=`Universal Enterprise Solutions, LLC · ${escape(address)}<br>
  ${link ? '<a style="color:#175476" href="'+link+'">Unsubscribe</a>' : "Preview only · Personal unsubscribe link added at delivery"}`
  return layout(copy.fields.map(escape),["Contracting","Compliance","Project delivery","This week"],'<h2 style="font:bold 22px Georgia,serif">Federal Register reading list</h2>'+sources,footer)
}
async function send(env, key, message) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.RESEND_INSIGHTS_API_KEY.trim(),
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
function reviewOrigin(value) {
  return (value || "").trim().replace(/\/$/, "").toLowerCase();
}
export async function run(
  env,
  now = new Date(),
  mail = send,
  lookup = research,
) {
  if (!env.MODE || env.MODE.toLowerCase() === "off") return;
  // Tolerate dashboard formatting only for review. Delivery requires an exact match.
  if (env.MODE.trim().toLowerCase() !== "review" && env.MODE !== "delivery") throw Error("Invalid MODE");
  const DB = env.DB;
  const REVIEWER = env.REVIEWER?.trim();
  const ORIGIN = reviewOrigin(env.ORIGIN);
  const ADDRESS = env.ADDRESS?.trim() &&
    [env.ADDRESS, env.PHONE].filter(Boolean).join(" · ");
  const invalid = [];
  if (!DB?.prepare || !DB?.batch) invalid.push("DB");
  if (!ADDRESS) invalid.push("ADDRESS");
  if (!env.RESEND_INSIGHTS_API_KEY?.trim()) invalid.push("RESEND_INSIGHTS_API_KEY");
  if (!REVIEWER || !/^[\w.+-]+@[\w.-]+$/.test(REVIEWER)) invalid.push("REVIEWER");
  if (!/^https:\/\/ues-insights-review\.[a-z0-9-]+\.workers\.dev$/.test(ORIGIN))
    invalid.push("ORIGIN");
  if (invalid.length) throw Error("Missing or invalid review settings: " + invalid.join(", "));
  const sql = (q, ...args) => DB.prepare(q).bind(...args);
  const day = 86400000,
    week = 7 * day;
  const approvals = new Set(
    (env.APPROVED_DIGESTS || "").split(/[,\s]+/).filter(Boolean),
  );
  async function inspect(row) {
    const issue_date = row.issue_date;
    const copy = JSON.parse(row.copy);
    if (
      copy.fields.length !== 9 ||
      copy.fields.some((v) => typeof v !== "string" || !v.trim()) ||
      !copy.sources.length ||
      copy.sources.some(
        ([, , url]) =>
          !/^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(
            url,
          ),
      )
    )
      throw Error("Invalid draft");
    const subject = copy.fields[1];
    const html = render(copy, ADDRESS, null);
    const digest = await hash(
      JSON.stringify([issue_date, from, subject, html, ORIGIN, REVIEWER]),
    );
    if (row.approved && row.approved !== digest)
      throw Error("Released issue changed");
    return { copy, subject, html, digest };
  }
  // Reconcile one released edition per run, without blocking a new review batch.
  if (env.MODE === "delivery") {
    const due = (
      await sql(
        "SELECT * FROM insights_issues WHERE report IS NULL AND release_after<=? ORDER BY approved IS NULL DESC, release_after",
        now.getTime(),
      ).all()
    ).results;
    for (const row of due) {
      if (!row.approved && now.getTime() >= row.release_after + day) continue;
      const choices = [...approvals].filter((key) =>
        key.startsWith(row.issue_date + ":"),
      );
      if (choices.length) {
        if (choices.length !== 1 || approvals.has(row.preview))
          throw Error("Conflicting weekly selections");
        const digest = choices[0].slice(11);
        const reserve = await sql(
          "SELECT * FROM insights_reserves WHERE batch=? AND preview=?",
          row.batch,
          digest,
        ).first();
        if (!reserve || (row.approved && row.approved !== digest)) continue;
        const data = await inspect(reserve);
        if (data.digest !== digest) continue;
        const used = await sql(
          "SELECT issue_date FROM insights_issues WHERE approved=?",
          digest,
        ).first();
        if (used && used.issue_date !== row.issue_date) continue;
        await dispatch(row, data);
      } else {
        if (
          !approvals.has(row.preview) ||
          (row.approved && row.approved !== row.preview)
        )
          continue;
        const issueData = await inspect(row);
        if (issueData.digest !== row.preview) continue;
        await dispatch(row, issueData);
      }
      break;
    }
  }
  const latest = await sql(
    "SELECT MAX(batch) AS start FROM insights_issues",
  ).first();
  if (latest?.start == null || now.getTime() >= latest.start + 4 * week) {
    const { sources } = await lookup(now);
    const first = (
      await sql(
        "SELECT (SELECT COUNT(*) FROM insights_issues)+(SELECT COUNT(*) FROM insights_reserves) AS n",
      ).first()
    ).n;
    const batch = now.getTime();
    await DB.batch(
      Array.from({ length: 6 }, (_, i) => {
        const when = batch + (i + 1) * week;
        const date = new Date(when).toISOString().slice(0, 10);
        const [topic, ...text] = calendar[(first + i) % calendar.length];
        if (i >= 4) {
          const key = batch + "-bonus-" + (i - 3);
          const extra = { fields: [topic, ...text], sources };
          return sql(
            "INSERT OR IGNORE INTO insights_reserves(issue_date,copy,batch) VALUES(?,?,?)",
            key,
            JSON.stringify(extra),
            batch,
          );
        }
        const copy = { fields: [date + " / " + topic, ...text], sources };
        return sql(
          "INSERT OR IGNORE INTO insights_issues(issue_date,copy,batch,release_after) VALUES(?,?,?,?)",
          date,
          JSON.stringify(copy),
          batch,
          when,
        );
      }),
    );
  }
  const rows = (
    await sql(
      "SELECT * FROM insights_issues WHERE approved IS NULL AND release_after>? ORDER BY release_after",
      now.getTime(),
    ).all()
  ).results;
  const reserves = (
    await sql(
      "SELECT * FROM insights_reserves WHERE batch=(SELECT MAX(batch) FROM insights_issues) ORDER BY issue_date",
    ).all()
  ).results;
  const previews = [];
  for (const row of [...rows, ...reserves]) {
    const data = await inspect(row);
    if (data.digest !== row.preview) previews.push({ ...data, row });
  }
  if (!previews.length) return;
  const key = await hash(previews.map((p) => p.digest).join(","));
  await mail(env, "review-" + key, {
    to: [REVIEWER],
    subject:
      "[Review] UES Insights • " + previews.length + " drafts for review",
    html:
      '<div style="background-color:#ffffff;color:#282e35;padding:12px;font:16px/1.5 Arial,sans-serif;overflow-wrap:anywhere">' +
      "<p>Check the sources and mailing address. Approve each edition separately by its reference. For a replacement, specify the weekly date and the bonus reference instead of the original. Each bonus can fill one slot. Unapproved editions are skipped. Replies do not trigger delivery.</p>" +
      previews
        .map(
          (p) =>
            `<hr><h2>${p.row.release_after ? p.row.issue_date : "Bonus " + p.row.issue_date.slice(-1)} · ${escape(p.subject)}</h2>${p.html}<p>Approval reference</p><code style="word-break:break-all">${p.digest}</code>`,
        )
        .join("") + "</div>",
  });
  await DB.batch(
    previews.map(({ digest, row }) =>
      sql(
        row.release_after
          ? "UPDATE insights_issues SET preview=? WHERE issue_date=? AND copy=?"
          : "UPDATE insights_reserves SET preview=? WHERE issue_date=? AND copy=?",
        digest,
        row.issue_date,
        row.copy,
      ),
    ),
  );
  async function dispatch(row, { copy, subject, digest }) {
    const issue_date = row.issue_date;
    const issue = () =>
      sql(
        "SELECT * FROM insights_issues WHERE issue_date=?",
        issue_date,
      ).first();
    if (!row.approved) {
      await DB.batch([
        sql(
          "UPDATE insights_issues SET approved=? WHERE issue_date=? AND copy=? AND preview=? AND approved IS NULL",
          digest,
          issue_date,
          row.copy,
          row.preview,
        ),
        sql(
          `INSERT OR IGNORE INTO insights_delivery(issue_date,subscriber,generation,token,state)
        SELECT ?,id,unsubscribe_token_hash,lower(hex(randomblob(32))),'pending' FROM subscribers
        WHERE ${eligible} AND EXISTS(SELECT 1 FROM insights_issues WHERE issue_date=? AND approved=?)`,
          issue_date,
          issue_date,
          digest,
        ),
      ]);
      if ((await issue()).approved !== digest) return;
    }
    const { results } = await sql(
      "SELECT subscriber FROM insights_delivery WHERE issue_date=? AND state='pending' LIMIT 10",
      issue_date,
    ).all();
    for (const { subscriber: id } of results) {
      const claim = await sql(
        `UPDATE insights_delivery SET state='reserved' WHERE issue_date=? AND subscriber=? AND state='pending' RETURNING token,generation`,
        issue_date,
        id,
      ).first();
      if (!claim) continue;
      const update = (state, provider = null) =>
        sql(
          "UPDATE insights_delivery SET state=?,provider=? WHERE issue_date=? AND subscriber=?",
          state,
          provider,
          issue_date,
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
        "UPDATE insights_delivery SET token=? WHERE issue_date=? AND subscriber=?",
        await hash(token),
        issue_date,
        id,
      ).run();
      const link = ORIGIN + "/unsubscribe/" + token;
      const receipt = await mail(env, "issue-" + issue_date + "-" + id, {
        to: [recipient.email],
        subject,
        html: render(copy, ADDRESS, link),
        headers: {
          "List-Unsubscribe": "<" + link + ">",
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      });
      await update("accepted", receipt);
      if (mail === send)
        await new Promise((resolve) => setTimeout(resolve, 650));
    }
    if (results.length) return;
    const receipts = (
      await sql(
        "SELECT subscriber,provider FROM insights_delivery WHERE issue_date=? AND state='accepted' LIMIT 10",
        issue_date,
      ).all()
    ).results;
    for (const r of receipts) {
      const res = await fetch(
        "https://api.resend.com/emails/" + encodeURIComponent(r.provider),
        { headers: { Authorization: "Bearer " + env.RESEND_INSIGHTS_API_KEY.trim() } },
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
        "UPDATE insights_delivery SET state=? WHERE issue_date=? AND subscriber=? AND state='accepted'",
        state,
        issue_date,
        r.subscriber,
      ).run();
      await new Promise((resolve) => setTimeout(resolve, 650));
    }
    const counts = (
      await sql(
        "SELECT state,count(*) AS n FROM insights_delivery WHERE issue_date=? GROUP BY state",
        issue_date,
      ).all()
    ).results;
    if (counts.some((c) => ["pending", "accepted"].includes(c.state))) return;
    const summary =
      counts.map((c) => c.state + " " + c.n).join(", ") ||
      "No confirmed subscribers";
    await mail(env, "report-" + digest, {
      to: [REVIEWER],
      subject: "UES Insights dispatch " + issue_date,
      text:
        summary +
        "\nReserved requires manual reconciliation. Counts reflect the latest provider event at polling time. Opens and clicks depend on existing tracking settings.",
    });
    await sql(
      "UPDATE insights_issues SET report=? WHERE issue_date=?",
      summary,
      issue_date,
    ).run();
  }
}
export default {
  scheduled(event, env) {
    return run(env, new Date(event.scheduledTime));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const match = url.pathname.match(/^\/unsubscribe\/([a-f0-9]{64})$/);
    if (!match || url.origin !== reviewOrigin(env.ORIGIN))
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
