
import { requestConfirmation } from './newsletter.js';

const ADMIN = 'teisha@agdynamix.com';
const DOMAIN = 'universalenterprisesolutions.com';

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

async function sendEmail(env, message, key) {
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
    return true;

  } catch {
    console.error('UES email request failed', key);
    return false;
  }
}

export async function onRequestPost({ request, env }) {

  const reply = (message, status) =>
    Response.json(
      { ok: false, error: message },
      {
        status,
        headers: { 'Cache-Control': 'no-store' }
      }
    );

  try {
    const url = new URL(request.url);

    if (request.headers.get('Origin') !== url.origin) {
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
      return reply('Missing request body', 400);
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
      return reply('Invalid request', 400);
    }

    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      return reply('Invalid request', 400);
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
      return reply('Invalid submission', 400);
    }

    if (
      d.kind === 'lead' &&
      (!val('name') || !val('overview', 4000))
    ) {
      return reply('Required fields missing', 400);
    }

    // Cloudflare Turnstile verification

    const token = d.turnstileToken;

    if (
      typeof token !== 'string' ||
      !token.trim() ||
      token.length > 2048
    ) {
      return reply('Security verification required', 400);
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
        '2026-12-draft',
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

      const saved = await env.DB.prepare(`
        INSERT INTO leads
        (
          email,
          name,
          organization,
          phone,
          inquiry_type,
          location,
          budget,
          overview,
          attribution,
          consent_version
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        email,
        val('name'),
        val('organization'),
        val('phone'),
        val('type'),
        val('location'),
        val('budget'),
        val('overview', 4000),
        attribution,
        '2026-12-draft'
      ).run();

      const ref = `UES-L-${saved.meta.last_row_id}`;

      const fields = [
        ['Reference', ref],
        ['Name', val('name')],
        ['Organization', val('organization')],
        ['Email', email],
        ['Phone', val('phone')],
        ['Inquiry type', val('type')]
      ];

      const acknowledgment =
        `Thank you for contacting Universal Enterprise Solutions. ` +
        `Your inquiry has been received. ` +
        `Our team will review your submission. ` +
        `Your reference number is ${ref}. ` +
        `Please avoid sending sensitive project information by email.`;

      await Promise.all([

        // Internal business development notification

        sendEmail(
          env,
          {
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
          },
          `${ref}-alert`
        ),

        // Client acknowledgment email

        sendEmail(
          env,
          {
            from: `Universal Enterprise Solutions <inquiries@${DOMAIN}>`,
            to: [email],
            reply_to: ADMIN,
            subject: `Your UES inquiry — ${ref}`,
            text: acknowledgment,

            html: template(
              'Thank You for Your Inquiry',
              `
                <p>Dear ${escapeHtml(val('name'))},</p>
                <p>${escapeHtml(acknowledgment)}</p>
              `
            )
          },
          `${ref}-ack`
        )

      ]);
    }

    return Response.json(
      { ok: true },
      {
        headers: { 'Cache-Control': 'no-store' }
      }
    );

  } catch {
    return reply('Service temporarily unavailable', 503);
  }
}
