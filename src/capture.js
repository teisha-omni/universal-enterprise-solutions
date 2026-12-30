import { recordSignal, verificationReason } from './signals.js';
import { capacity } from './capacity.js';

import { requestConfirmation } from './newsletter.js';

export const ADMIN = 'teisha@agdynamix.com';
export const DOMAIN = 'universalenterprisesolutions.com';

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

function template(title, body) {
  return `
    <div style="background:#f4f5f7;padding:24px;font-family:Arial,sans-serif;color:#142b45">
      <div style="max-width:600px;margin:auto;background:white">
        <div style="background:#142b45;color:white;padding:24px;border-bottom:4px solid #b49a65">
          <strong>UNIVERSAL ENTERPRISE SOLUTIONS</strong>
          <p style="margin-bottom:0">Strategy. Compliance. Execution.</p>
        </div>
        <div style="padding:24px">
          <h2>${escapeHtml(title)}</h2>
          ${body}
        </div>
        <div style="padding:20px;border-top:1px solid #ddd;font-size:12px">
          Universal Enterprise Solutions LLC<br>
          ${DOMAIN}
        </div>
      </div>
    </div>`;
}

export async function sendEmail(env, message, key) {
  try {
    if (!env.RESEND_API_KEY) {
      throw new Error('Missing credentials');
    }

    const response = await fetch(
      'https://api.resend.com/emails',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': key
        },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(8000)
      }
    );

    if (!response.ok) {
      console.error(
        'UES email rejected',
        key,
        response.status
      );
      return false;
    }

    console.log('UES email accepted', key);
    const { id } = await response.json();
    return id || false;

  } catch {
    console.error('UES email request failed', key);
    return false;
  }
}

export async function onRequestPost({ request, env, ctx }) {

  const reply = (message, status, reason) => {
    if (status === 400) console.info('ues-capture validation', reason);
    return Response.json(
      { ok: false, error: message },
      {
        status,
        headers: { 'Cache-Control': 'no-store' }
      }
    );
  };

  try {
    const url = new URL(request.url);

    if (request.headers.get('Origin') !== url.origin) {
      console.info('ues-capture info origin_rejected');
      if (env.DB && url.hostname === DOMAIN) ctx?.waitUntil?.(recordSignal(env.DB, 'origin'));
      return reply('Forbidden', 403);
    }

    if (!env.DB || !env.TURNSTILE_SECRET_KEY) {
      return reply('Service unavailable', 503);
    }

    if (!(request.headers.get('Content-Type') || '')
      .toLowerCase()
      .startsWith('application/json')) {
      return reply('Unsupported content type', 415);
    }

    const reader = request.body?.getReader();

    if (!reader) {
      return reply('Missing request body', 400, 'body_missing');
    }

    const decoder = new TextDecoder();

    let raw = '';
    let size = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > 16000) {
        await reader.cancel();
        return reply('Request too large', 413);
      }

      raw += decoder.decode(value, { stream: true });
    }

    raw += decoder.decode();

    let d;

    try {
      d = JSON.parse(raw);
    } catch {
      return reply('Invalid request', 400, 'json_invalid');
    }

    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      return reply('Invalid request', 400, 'object_required');
    }

    const val = (key, max = 200) =>
      typeof d[key] === 'string'
        ? d[key].trim().slice(0, max)
        : '';

    const email = typeof d.email === 'string'
      ? d.email.trim().toLowerCase()
      : '';

    if (
      d.website ||
      d.consent !== 'yes' ||
      !['lead', 'subscriber'].includes(d.kind) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254
    ) {
      return reply('Invalid submission', 400, 'invalid_fields');
    }

    if (
      d.kind === 'lead' &&
      (!val('name') || !val('overview', 4000))
    ) {
      return reply('Required fields missing', 400, 'lead_incomplete');
    }

    // Cloudflare Turnstile verification

    const token = d.turnstileToken;

    if (
      typeof token !== 'string' ||
      !token.trim() ||
      token.length > 2048
    ) {
      return reply('Security verification required', 400, 'token_missing_or_invalid');
    }

    const verification = new URLSearchParams({
      secret: env.TURNSTILE_SECRET_KEY,
      response: token
    });

    const ip = request.headers.get('CF-Connecting-IP');

    if (ip) verification.set('remoteip', ip);

    const verificationResponse = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: verification
      }
    );

    if (!verificationResponse.ok) {
      return reply('Security service unavailable', 503);
    }

    const result = await verificationResponse.json();

    const allowedHosts = [
      DOMAIN,
      `www.${DOMAIN}`,
      'universal-enterprise-solutions.teisha.workers.dev'
    ];

    if (
      !result.success ||
      !allowedHosts.includes(result.hostname) ||
      result.hostname !== url.hostname
    ) {
      console.warn('ues-capture warning verification_failed');
      if (env.DB && url.hostname === DOMAIN) ctx?.waitUntil?.(recordSignal(env.DB, verificationReason(result)));
      return reply('Security verification failed', 403);
    }

    // Marketing attribution

    const attribution = JSON.stringify(
      Object.fromEntries(
        [
          'utm_source',
          'utm_medium',
          'utm_campaign',
          'utm_content',
          'utm_term',
          'referrer'
        ].map(key => [key, val(key, 300)])
      )
    );

    // Newsletter subscription processing

    if (d.kind === 'subscriber') {

      const saved = await env.DB.prepare(`
        INSERT INTO subscribers
        (
          email,
          interest,
          attribution,
          consent_version,
          consent_source
        )
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(email) DO NOTHING
      `).bind(
        email,
        val('interest'),
        attribution,
        'ues-web-v2',
        'UES Website'
      ).run();

      const emailTasks = [];

      // Internal notification for new subscribers only

      if (saved.meta.changes > 0) {

        const ref = `UES-S-${saved.meta.last_row_id}`;

        emailTasks.push(
          sendEmail(
            env,
            {
              from: `UES Notifications <notifications@${DOMAIN}>`,
              to: [ADMIN],
              subject: `New subscription request — ${ref}`,

              text: `
Reference: ${ref}
Email: ${email}
Interest: ${val('interest')}
Status: Pending Confirmation
              `.trim(),

              html: template(
                'New Subscription Request',
                `
                  <p>Reference: ${ref}</p>
                  <p>Email: ${escapeHtml(email)}</p>
                  <p>Interest: ${escapeHtml(val('interest'))}</p>
                  <p>Status: Pending Confirmation</p>
                `
              )
            },
            `${ref}-alert`
          )
        );
      }

      // Confirmation for new and existing pending subscribers.
      // The newsletter module enforces status and resend limits.

      emailTasks.push(
        requestConfirmation({
          env,
          email,
          origin: url.origin
        }).catch(() => {
          console.error(
            'Newsletter confirmation processing failed'
          );
          return false;
        })
      );

      // Preserve saved subscriptions even if email delivery fails.

      await Promise.allSettled(emailTasks);

    } else {

      // Business development lead processing

      const id = d.submissionId ?? crypto.randomUUID();
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) {
        return reply('Invalid submission ID', 400, 'submission_id_invalid');
      }
      const fields = [email, val('name'), val('organization'), val('phone'),
        val('type'), val('location'), val('budget'), val('overview', 4000)];
      // A changed inquiry must never be silently discarded on retry.
      const key = await fingerprint([id, ...fields]);
      const recipientHash = await fingerprint([key, email]);
      const [saved] = await env.DB.batch([
        env.DB.prepare(`INSERT INTO leads
          (email,name,organization,phone,inquiry_type,location,budget,overview,
           attribution,consent_version,submission_key,is_test)
          VALUES (?,?,?,?,?,?,?,?,?,'ues-web-v2',?,?)
          ON CONFLICT(submission_key) DO NOTHING RETURNING id`)
          .bind(...fields, attribution, key, email === env.LEAD_TEST_EMAIL?.trim().toLowerCase() ? 1 : 0),
        env.DB.prepare(`INSERT INTO lead_notifications(lead_id,kind,recipient_hash)
          SELECT id,kind,? FROM leads CROSS JOIN
          (SELECT 'alert' AS kind UNION ALL SELECT 'ack')
          WHERE submission_key=? ON CONFLICT(lead_id,kind) DO NOTHING`).bind(recipientHash, key)
      ]);
      const leadId = saved.results[0]?.id;
      if (leadId) {
        try {
          await Promise.all(['alert','ack'].map(kind => deliver(env, leadId, kind)));
        } catch {
          console.error('Saved lead awaiting recovery', leadId);
        }
      }
    }

    return Response.json(
      { ok: true },
      {
        headers: { 'Cache-Control': 'no-store' }
      }
    );

  } catch {
    console.error('ues-capture critical processing_failed');
    return reply('Service temporarily unavailable', 503);
  }
}

async function fingerprint(values) {
  const digest = await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(JSON.stringify(values)));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}

function leadMessage(lead, kind) {
  const { email } = lead;
  const ref = `UES-L-${lead.id}`;

  const fields = [
    ['Reference', ref],
    ['Name', lead.name],
    ['Organization', lead.organization],
    ['Email', email],
    ['Phone', lead.phone],
    ['Inquiry type', lead.inquiry_type]
  ];

  const acknowledgment =
    `Thank you for contacting Universal Enterprise Solutions. ` +
    `Your inquiry has been received. ` +
    `Our team will review your submission. ` +
    `Your reference number is ${ref}. ` +
    `Please avoid sending sensitive project information by email.`;

  return kind === "alert" ? {
    from: `UES Notifications <notifications@${DOMAIN}>`,
    to: [ADMIN],
    subject: `New UES inquiry — ${ref}`,

    text:
      fields.map(([k, v]) => `${k}: ${v}`).join('\n') +
      '\nFull project details are stored in D1.',

    html: template(
      'New Business Inquiry',
      fields.map(([k, v]) =>
        `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}</p>`
      ).join('') +
      '<p>Full project details are stored in D1.</p>'
    )
  } : {
    from: `Universal Enterprise Solutions <inquiries@${DOMAIN}>`,
    to: [email],
    reply_to: ADMIN,
    subject: `Your UES inquiry — ${ref}`,
    text: acknowledgment,

    html: template(
      'Thank You for Your Inquiry',
      `
        <p>Dear ${escapeHtml(lead.name)},</p>
        <p>${escapeHtml(acknowledgment)}</p>
      `
    )
  };
}

// Lease before sending. A terminated invocation leaves a recoverable pending row.
// Bound retries well inside Resend's 24-hour idempotency window.
async function deliver(env, id, kind) {
  const job = await env.DB.prepare(`UPDATE lead_notifications
    SET attempts=attempts+1, last_attempt=unixepoch(),
        due=unixepoch()+300*(1 << attempts)
    WHERE lead_id=? AND kind=? AND state='pending' AND due<=unixepoch()
      AND attempts<6 AND created>unixepoch()-82800 RETURNING attempts,recipient_hash`)
    .bind(id, kind).first();
  if (!job) return;
  const lead = await env.DB.prepare(`SELECT id,name,email,phone,organization,inquiry_type,submission_key
    FROM leads WHERE id=? AND archived_at IS NULL
      AND EXISTS (SELECT 1 FROM lead_notifications n
        WHERE n.lead_id=leads.id AND n.kind=? AND n.state='pending')`).bind(id, kind).first();
  if (!lead) return;
  if (kind === 'ack' && await fingerprint([lead.submission_key, lead.email]) !== job.recipient_hash) {
    await env.DB.prepare(`UPDATE lead_notifications SET state='failed'
      WHERE lead_id=? AND kind='ack' AND state='pending'`).bind(id).run();
    console.error('Lead recipient changed', id);
    return;
  }
  const provider = await sendEmail(env, leadMessage(lead, kind), `UES-L-${id}-${kind}`);
  const state = provider ? 'accepted' : job.attempts >= 6 ? 'failed' : 'pending';
  await env.DB.prepare(`UPDATE lead_notifications SET state=?, provider_id=?,
    accepted_at=CASE WHEN ?='accepted' THEN unixepoch() END
    WHERE lead_id=? AND kind=? AND attempts=?
      AND (state='pending' OR (state='cancelled' AND ?='accepted'))`)
    .bind(state, provider || null, state, id, kind, job.attempts, state).run();
  if (state === 'failed') console.error('Lead notification exhausted', id, kind);
}

export async function reconcile(env, scheduledTime) {
  await env.DB.prepare(`UPDATE lead_notifications SET state='failed'
    WHERE state='pending' AND (created<=unixepoch()-82800 OR
      (attempts>=6 AND last_attempt<=unixepoch()-300))`).run();
  const { results } = await env.DB.prepare(`SELECT lead_id,kind FROM lead_notifications
    WHERE state='pending' AND due<=unixepoch() ORDER BY due LIMIT 10`).all();
  for (let i = 0; i < results.length; i += 5) {
    await Promise.all(results.slice(i,i+5).map(row => deliver(env,row.lead_id,row.kind)));
  }
  const failures = await env.DB.prepare(`SELECT count(*) AS n FROM lead_notifications
    WHERE state='failed'`).first();
  const date = new Date(scheduledTime);
  if (date.getUTCHours() === 16 && date.getUTCMinutes() === 0) {
    const newsletter = await capacity(env.DB);
    const counts = await env.DB.prepare(`SELECT count(*) AS leads,
      sum(CASE WHEN (SELECT count(*) FROM lead_notifications n
        WHERE n.lead_id=l.id AND state IN ('accepted','cancelled'))<2 THEN 1 ELSE 0 END) AS incomplete
      FROM leads l WHERE is_test=0 AND submission_key IS NOT NULL
        AND created_at>=datetime('now','-1 day')`).first();
    const sent = await sendEmail(env, {
      from: `UES Notifications <notifications@${DOMAIN}>`, to: [ADMIN],
      subject: 'UES daily lead reconciliation' + newsletter.suffix,
      text: `Past 24 hours: ${counts.leads} tracked non-test inquiries, ${counts.incomplete || 0} with pending or failed notifications. Total failed notifications including tests: ${failures.n}. Check D1 and Resend for delivery.\n\n${newsletter.text}`
    }, 'lead-summary-' + date.toISOString().slice(0,10));
    if (!sent) throw new Error('Lead reconciliation email failed');
  }
  // Surface an independent Worker error even when email is unavailable.
  if (failures.n) throw new Error('Unresolved lead notifications: ' + failures.n);
}
