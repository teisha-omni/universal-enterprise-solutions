
const DOMAIN = 'universalenterprisesolutions.com';
const ADMIN = 'teisha@agdynamix.com';

const CONFIRMATION_HOURS = 24;
const RESEND_MINUTES = 15;

const ALLOWED_HOSTS = [
  DOMAIN,
  `www.${DOMAIN}`,
  'universal-enterprise-solutions.teisha.workers.dev'
];

const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

// Secure random tokens

function generateToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashToken(token) {
  const bytes = new TextEncoder().encode(token);

  const digest = await crypto.subtle.digest(
    'SHA-256',
    bytes
  );

  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function validToken(token) {
  return typeof token === 'string' &&
    /^[a-f0-9]{64}$/.test(token);
}

// Branded email template

function emailTemplate(title, body) {
  return `
    <div style="background:#f4f5f7;padding:24px;font-family:Arial,sans-serif;color:#142b45">
      <div style="max-width:600px;margin:auto;background:#ffffff">
        <div style="background:#142b45;color:#ffffff;padding:24px;border-bottom:4px solid #b49a65">
          <strong>UNIVERSAL ENTERPRISE SOLUTIONS</strong>
          <p>Strategy. Compliance. Execution.</p>
        </div>
        <div style="padding:28px;line-height:1.6">
          <h2>${escapeHtml(title)}</h2>
          ${body}
        </div>
        <div style="padding:20px;border-top:1px solid #dddddd;font-size:12px">
          Universal Enterprise Solutions LLC<br>
          ${DOMAIN}
        </div>
      </div>
    </div>`;
}

function emailButton(label, url) {
  return `
    <p style="margin:28px 0">
      <a href="${escapeHtml(url)}"
        style="display:inline-block;background:#142b45;color:#ffffff;padding:14px 24px;text-decoration:none;border-bottom:3px solid #b49a65">
        ${escapeHtml(label)}
      </a>
    </p>`;
}

// Resend email delivery

async function sendEmail(env, message) {
  try {
    if (!env.RESEND_API_KEY) return false;

    const response = await fetch(
      'https://api.resend.com/emails',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(8000)
      }
    );

    if (!response.ok) {
      console.error(
        'Newsletter email rejected',
        response.status
      );
      return false;
    }

    return true;

  } catch {
    console.error('Newsletter email request failed');
    return false;
  }
}

// Subscription confirmation request

export async function requestConfirmation({
  env,
  email,
  origin
}) {
  if (!env.DB) return false;

  const url = new URL(origin);

  if (
    url.protocol !== 'https:' ||
    !ALLOWED_HOSTS.includes(url.hostname)
  ) {
    return false;
  }

  const subscriber = await env.DB.prepare(`
    SELECT id, status
    FROM subscribers
    WHERE email = ?
  `).bind(email).first();

  if (
    !subscriber ||
    subscriber.status !== 'Pending Confirmation'
  ) {
    return false;
  }

  const now = new Date();

  const cutoff = new Date(
    now.getTime() - RESEND_MINUTES * 60000
  ).toISOString();

  const expires = new Date(
    now.getTime() +
    CONFIRMATION_HOURS * 3600000
  ).toISOString();

  const confirmationToken = generateToken();

  const confirmationHash = await hashToken(
    confirmationToken
  );

  const updated = await env.DB.prepare(`
    UPDATE subscribers
    SET
      confirmation_token_hash = ?,
      confirmation_expires_at = ?,
      last_confirmation_sent_at = ?,
      consent_source = ?
    WHERE id = ?
      AND status = 'Pending Confirmation'
      AND (
        last_confirmation_sent_at IS NULL
        OR last_confirmation_sent_at <= ?
      )
  `).bind(
    confirmationHash,
    expires,
    now.toISOString(),
    'UES Website',
    subscriber.id,
    cutoff
  ).run();

  if (!updated.meta.changes) return false;

  const confirmationUrl =
    `${url.origin}/newsletter/confirm?token=${confirmationToken}`;

  const sent = await sendEmail(env, {
    from: `UES Insights <insights@${DOMAIN}>`,
    to: [email],
    reply_to: ADMIN,
    subject: 'Confirm Your UES Insights Subscription',

    text: `
Thank you for your interest in UES Insights.

Confirm your subscription using this link:

${confirmationUrl}

This link expires in 24 hours.

If you did not request this subscription,
you may disregard this email.
    `.trim(),

    html: emailTemplate(
      'Confirm Your Subscription',
      `
        <p>Thank you for your interest in UES Insights.</p>

        <p>Receive professional insights, industry developments,
        strategic opportunities and company announcements.</p>

        <p>Please confirm your email address to complete
        your subscription.</p>

        ${emailButton(
          'Confirm My Subscription',
          confirmationUrl
        )}

        <p>This link expires in 24 hours.</p>

        <p>If you did not request this subscription,
        you may disregard this email.</p>
      `
    )
  });

  if (!sent) {
    await env.DB.prepare(`
      UPDATE subscribers
      SET last_confirmation_sent_at = NULL
      WHERE id = ?
        AND confirmation_token_hash = ?
        AND status = 'Pending Confirmation'
    `).bind(
      subscriber.id,
      confirmationHash
    ).run();
  }

  return sent;
}

// Branded browser response

function page(title, content, status = 200) {
  return new Response(
    `<!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport"
          content="width=device-width,initial-scale=1">
        <meta name="robots" content="noindex,nofollow">
        <title>${escapeHtml(title)} | UES</title>
        <style>
          *{box-sizing:border-box}
          body{
            margin:0;
            background:#f4f5f7;
            color:#142b45;
            font-family:Arial,sans-serif;
            line-height:1.6
          }
          main{
            max-width:650px;
            margin:60px auto;
            padding:30px;
            background:#fff;
            border-top:5px solid #b49a65
          }
          button{
            background:#142b45;
            color:white;
            padding:14px 24px;
            border:0;
            cursor:pointer;
            font-size:16px
          }
          a{color:#142b45}
          footer{
            margin-top:30px;
            font-size:13px;
            border-top:1px solid #ddd;
            padding-top:20px
          }
        </style>
      </head>
      <body>
        <main>
          <strong>UNIVERSAL ENTERPRISE SOLUTIONS</strong>
          <h1>${escapeHtml(title)}</h1>
          ${content}
          <footer>
            Universal Enterprise Solutions LLC<br>
            Strategy. Compliance. Execution.<br>
            <a href="/">Return to Website</a>
          </footer>
        </main>
      </body>
    </html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'strict-origin',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
      }
    }
  );
}

// Confirmation and unsubscribe routes

export async function handleNewsletter(request, env) {
  try {
    const url = new URL(request.url);

    if (
      !env.DB ||
      !ALLOWED_HOSTS.includes(url.hostname)
    ) {
      return page(
        'Service Unavailable',
        '<p>Please try again later.</p>',
        503
      );
    }

    const confirming =
      url.pathname === '/newsletter/confirm';

    const unsubscribing =
      url.pathname === '/newsletter/unsubscribe';

    if (!confirming && !unsubscribing) {
      return page('Page Not Found', '', 404);
    }

    let token;

    if (request.method === 'GET') {

      token = url.searchParams.get('token');

      if (!validToken(token)) {
        return page(
          'Invalid Link',
          '<p>This subscription link is invalid.</p>',
          400
        );
      }

      const title = confirming
        ? 'Confirm Your Subscription'
        : 'Unsubscribe from UES Insights';

      const label = confirming
        ? 'Confirm Subscription'
        : 'Unsubscribe';

      return page(
        title,
        `
          <p>Please select the button below to complete
          your request.</p>

          <form method="POST"
            action="${escapeHtml(url.pathname)}">

            <input type="hidden" name="token"
              value="${escapeHtml(token)}">

            <button type="submit">
              ${escapeHtml(label)}
            </button>

          </form>
        `
      );
    }

    if (request.method !== 'POST') {
      return page('Method Not Allowed', '', 405);
    }

    if (
      request.headers.get('Origin') !== url.origin
    ) {
      return page('Request Not Allowed', '', 403);
    }

    const body = await request.formData();

    token = body.get('token');

    if (!validToken(token)) {
      return page('Invalid Link', '', 400);
    }

    const tokenHash = await hashToken(token);

    const now = new Date().toISOString();

    if (confirming) {

      const subscriber = await env.DB.prepare(`
        SELECT id, email
        FROM subscribers
        WHERE confirmation_token_hash = ?
          AND status = 'Pending Confirmation'
          AND confirmation_expires_at > ?
      `).bind(tokenHash, now).first();

      if (!subscriber) {
        return page(
          'Link Expired or Already Used',
          '<p>Please submit a new subscription request if needed.</p>',
          400
        );
      }

      const unsubscribeToken = generateToken();

      const unsubscribeHash = await hashToken(
        unsubscribeToken
      );

      const updated = await env.DB.prepare(`
        UPDATE subscribers
        SET
          status = 'Confirmed',
          confirmed_at = ?,
          confirmation_token_hash = NULL,
          confirmation_expires_at = NULL,
          unsubscribe_token_hash = ?,
          unsubscribed_at = NULL
        WHERE id = ?
          AND confirmation_token_hash = ?
          AND confirmation_expires_at > ?
          AND status = 'Pending Confirmation'
      `).bind(
        now,
        unsubscribeHash,
        subscriber.id,
        tokenHash,
        now
      ).run();

      if (!updated.meta.changes) {
        return page(
          'Link Already Used',
          '<p>This confirmation request is no longer active.</p>',
          400
        );
      }

      const unsubscribeUrl =
        `${url.origin}/newsletter/unsubscribe?token=${unsubscribeToken}`;

      await sendEmail(env, {
        from: `UES Insights <insights@${DOMAIN}>`,
        to: [subscriber.email],
        reply_to: ADMIN,
        subject: 'Welcome to UES Insights',

        text: `
Your subscription is confirmed.

Welcome to UES Insights.

Unsubscribe at any time:
${unsubscribeUrl}
        `.trim(),

        html: emailTemplate(
          'Welcome to UES Insights',
          `
            <p>Your subscription has been confirmed.</p>

            <p>Thank you for joining our professional
            network of business leaders, organizations
            and strategic partners.</p>

            <p>You may unsubscribe at any time using
            the link below.</p>

            <p>
              <a href="${escapeHtml(unsubscribeUrl)}">
                Unsubscribe
              </a>
            </p>
          `
        )
      });

      return page(
        'Subscription Confirmed',
        `
          <p>Thank you for subscribing to UES Insights.</p>

          <p>Your email address has been verified.</p>

          <p>
            <a href="${escapeHtml(unsubscribeUrl)}">
              Manage or cancel your subscription
            </a>
          </p>
        `
      );
    }

    // Unsubscribe processing

    const updated = await env.DB.prepare(`
      UPDATE subscribers
      SET
        status = 'Unsubscribed',
        unsubscribed_at = ?,
        confirmation_token_hash = NULL,
        confirmation_expires_at = NULL
      WHERE unsubscribe_token_hash = ?
        AND status = 'Confirmed'
    `).bind(now, tokenHash).run();

    if (!updated.meta.changes) {
      return page(
        'Subscription Not Active',
        '<p>This subscription is already inactive or the link is invalid.</p>'
      );
    }

    return page(
      'Successfully Unsubscribed',
      '<p>You will no longer receive UES Insights marketing communications.</p>'
    );

  } catch {
    console.error('Newsletter processing failed');

    return page(
      'Service Temporarily Unavailable',
      '<p>Please try again later.</p>',
      503
    );
  }
}
