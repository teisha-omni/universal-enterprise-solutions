import calendar from "./calendar.js";
import { renderBranded, validateBranded } from "./branded.mjs";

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
function layout(fields, resources, closing) {
  const [edition,subject,preview,title,intro,...sections] = fields;
  const topic = edition.split(" / ").at(-1);
  const colors = ["#c8ec74","#ffb796","#94dbff","#f9da69","#c8bcff","#88e4cb"];
  const number = calendar.findIndex(row => escape(row[0]) === topic);
  const accent = colors[Math.max(0,number) % colors.length];
  const budget = sections[0].startsWith("32 hours × $75 = $2,400 | ") ? `
    <div style="background:#f0f5ed;padding:18px;margin:22px 0">
      <strong style="font:bold 12px Arial;letter-spacing:1px">ILLUSTRATIVE BID BUDGET</strong>
      <p style="font:bold 24px Arial;margin:12px 0">32 hours × $75 = $2,400</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
        <td width="37.5%" bgcolor="#1e534b" height="15"></td>
        <td width="50%" bgcolor="#59a492"></td><td bgcolor="#ebae59"></td>
      </tr></table>
      <div style="margin-top:9px;font:15px/1.5 Arial">Estimator 12h · Writer 16h · Reviewer 4h</div>
    </div>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:640px;margin:auto;table-layout:fixed;overflow-wrap:anywhere;color:#142927;background:#fff">
    <tr><td bgcolor="#142927" style="padding:18px 6%;color:#fff;font:bold 16px Arial;letter-spacing:3px">
      <div style="display:none;max-height:0;overflow:hidden">${preview}</div>
      UES / INSIGHTS ${number>=0 ? '<span style="float:right">№ '+String(number+1).padStart(2,"0")+'</span>' : ""}
    </td></tr>
    <tr><td bgcolor="${accent}" style="background:${accent};padding:6%;color:#142927;font:bold 17px/1.5 Arial">
      <div style="font:bold 12px/1.6 monospace;letter-spacing:1.5px;text-transform:uppercase">${topic}</div>
      <h1 style="font:bold 36px/1.06 Arial;letter-spacing:-1px;margin:16px 0">${subject}</h1>${preview}
    </td></tr>
    <tr><td style="padding:6%;font:17px/1.6 Arial;color:#142927">
      <h2 style="font:bold 25px/1.2 Arial;margin:0 0 14px">${title}</h2>${intro}${budget}
      ${sections.slice(0,3).map((text,i)=> {
        const parts=text.split(" | ");
        const heading=parts.length>1 ? parts.shift() : "";
        return `<p style="margin:22px 0"><b>0${i+1}</b> &nbsp; ${heading && !(budget && !i) ? "<strong>"+heading+"</strong><br>" : ""}${parts.join(" | ")}</p>`;
      }).join("")}
      <div style="background:#f0f5ed;padding:20px;margin:24px 0"><b style="font:bold 12px monospace;letter-spacing:2px">ACTION LIST</b>
        ${sections[3].split(" | ").map(t=>`<p>□ &nbsp;${t}</p>`).join("")}
      </div>
      ${resources}
    </td></tr>
    <tr><td bgcolor="#eef0ed" style="padding:20px 6%;font:14px/1.6 Arial;color:#142927">${closing}</td></tr>
  </table>`;
}
function render(copy,address,link){
  if (copy.layout === "ues-navy-v1") return renderBranded(copy,address,link);
  const sources=copy.sources.map(([date,name,url])=>
    `<p>${escape(date)} · <a style="color:#175476" href="${escape(url)}">${escape(name)}</a></p>`).join("")
  const footer=`Universal Enterprise Solutions, LLC · ${escape(address)}<br>
  ${link ? '<a style="color:#175476" href="'+link+'">Unsubscribe</a>' : "Preview only · Personal unsubscribe link added at delivery"}`
  return layout(copy.fields.map(escape),'<h2 style="font:bold 22px Arial">Federal Register reading list</h2>'+sources,footer)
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
const quarterHour = 15 * 60_000;
function inReleaseSlot(event, threshold) {
  // Legacy thresholds between ticks belong to the next quarter hour.
  const slot = Math.ceil(threshold / quarterHour) * quarterHour;
  const wall = Date.now();
  return event?.cron === "*/15 * * * *" &&
    event.scheduledTime >= slot && event.scheduledTime < slot + 60_000 &&
    wall >= event.scheduledTime && wall < slot + 120_000;
}
// Only the platform scheduler supplies a release event to the live provider.
export async function run(env, now = new Date(), mail = send, lookup = research, event) {
  return processIssues(env, now, mail, lookup, mail === send ? undefined : event);
}
async function processIssues(env, now, mail, lookup, event) {
  if (!env.MODE || env.MODE.toLowerCase() === "off") return;
  // Tolerate dashboard formatting only for review. Delivery requires an exact match.
  if (env.MODE.trim().toLowerCase() !== "review" && env.MODE !== "delivery") throw Error("Invalid MODE");
  const retry = env.REVIEW_RETRY_ID?.trim();
  if (retry && (env.MODE !== "review" || !/^[a-zA-Z0-9_-]{8,64}$/.test(retry)))
    throw Error("REVIEW_RETRY_ID requires review mode and 8-64 letters, numbers, underscores or dashes");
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
    if (copy.layout === "ues-navy-v1" ? !validateBranded(copy) :
      copy.layout != null || !Array.isArray(copy.fields) || copy.fields.length !== 9 ||
      copy.fields.some((v) => typeof v !== "string" || !v.trim()) ||
      !Array.isArray(copy.sources) || !copy.sources.length ||
      copy.sources.some(([, , url]) => !/^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(url)))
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
      // Completed issues may still need receipt polling outside the slot.
      if (!row.approved && !inReleaseSlot(event, row.release_after)) continue;
      if (row.approved && await sql(
        "SELECT 1 FROM insights_delivery WHERE issue_date=? AND state='pending' LIMIT 1",
        row.issue_date,
      ).first()) continue;
      const choices = [...approvals].filter((key) =>
        key.startsWith(row.issue_date + ":"),
      );
      if (choices.length) {
        if (choices.length !== 1 || approvals.has(row.preview))
          throw Error("Conflicting weekly selections");
        const digest = choices[0].slice(11);
        const reserve = await sql(
          "SELECT * FROM insights_reserves r WHERE batch=? AND preview=? AND NOT EXISTS(SELECT 1 FROM insights_issues i WHERE i.batch=r.batch AND json_extract(i.copy,'$.promoted_reserve')=r.issue_date)",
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
        "SELECT (SELECT COUNT(*) FROM insights_issues)+(SELECT COUNT(*) FROM insights_reserves r WHERE NOT EXISTS(SELECT 1 FROM insights_issues i WHERE i.batch=r.batch AND json_extract(i.copy,'$.promoted_reserve')=r.issue_date)) AS n",
      ).first()
    ).n;
    const batch = now.getTime();
    await DB.batch(
      Array.from({ length: 6 }, (_, i) => {
        // Four weekly slots plus two standalone bonus days, each between regular editions.
        // Random choice is made once per atomic batch and persisted in the dated issue record.
        const offset = i<4?(i+1)*7:(i===4?9:23)+(crypto.getRandomValues(new Uint32Array(1))[0]%4);
        const when = batch + offset * day;
        const date = new Date(when).toISOString().slice(0, 10);
        const index=(first+i)%calendar.length;
        const [topic, ...text] = calendar[index];
        const copy = { layout:"ues-navy-v1", issue_number:String(index+1).padStart(2,"0"), fields:[date+" / "+topic,...text],sources, ...(i>=4?{bonus:true}:{}) };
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
      "SELECT * FROM insights_reserves r WHERE batch=(SELECT MAX(batch) FROM insights_issues) AND NOT EXISTS(SELECT 1 FROM insights_issues i WHERE i.batch=r.batch AND json_extract(i.copy,'$.promoted_reserve')=r.issue_date) ORDER BY issue_date",
    ).all()
  ).results;
  const previews = [], unchanged = [];
  for (const row of [...rows, ...reserves]) {
    const data = await inspect(row);
    (data.digest !== row.preview ? previews : unchanged).push({ ...data, row });
  }
  // Reserve before sending. A timeout must never trigger a repeated manual resend.
  let recovery = false;
  if (retry) {
    await DB.prepare("CREATE TABLE IF NOT EXISTS insights_review_retries (request_id TEXT PRIMARY KEY, requested_at INTEGER NOT NULL, receipt TEXT)").run();
    const reservation = await sql(
      "INSERT OR IGNORE INTO insights_review_retries(request_id, requested_at) VALUES(?, ?) RETURNING request_id",
      await hash(retry), now.getTime(),
    ).first();
    if (reservation && !previews.length) {
      recovery = true;
      previews.push(...unchanged);
    }
  }
  if (!previews.length) {
    console.info("ues-review no new previews");
    return;
  }
  const key = await hash(previews.map((p) => p.digest).join(","));
  const receipt = await mail(env, recovery ? "review-retry-" + await hash(retry) : "review-" + key, {
    to: [REVIEWER],
    subject:
      "[Review] UES Insights • " + previews.length + " drafts for review",
    html:
      '<div style="background-color:#ffffff;color:#282e35;padding:12px;font:16px/1.5 Arial,sans-serif;overflow-wrap:anywhere">' +
      "<p>Check the sources and mailing address. Approve each edition separately by its reference. Standalone bonus editions have their own scheduled dates. Legacy undated reserves may be selected only as a replacement. Each edition needs a matching fresh reference. Unapproved editions are skipped. Replies do not trigger delivery.</p>" +
      previews
        .map(
          (p) =>
            `<hr><h2>${p.row.release_after ? p.row.issue_date : "Bonus " + p.row.issue_date.slice(-1)} · ${escape(p.subject)}</h2>${p.html}<p>Approval reference</p><code style="word-break:break-all">${p.digest}</code>`,
        )
        .join("") + "</div>",
  });
  console.info("ues-review provider accepted", previews.length, recovery ? "retry" : "scheduled");
  if (recovery) {
    await sql("UPDATE insights_review_retries SET receipt=? WHERE request_id=?", receipt, await hash(retry)).run();
    return;
  }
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
      if (!inReleaseSlot(event, row.release_after)) return;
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
    // Never resume a missed or interrupted subscriber batch on a later tick.
    if (row.approved && results.length) return;
    for (const { subscriber: id } of results) {
      if (!inReleaseSlot(event, row.release_after)) return;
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
      if (!inReleaseSlot(event, row.release_after)) return;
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
    if (env.MODE === "delivery" && event.cron === "*/15 * * * *") event.noRetry();
    return processIssues(env, new Date(event.scheduledTime), send, research, event);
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

