import { archive } from './archive.js';
import { HEALTH_CRON, monitor } from './health.js';

import { onRequestPost, reconcile } from './capture.js';
import { handleNewsletter } from './newsletter.js';

const canonical = 'https://universalenterprisesolutions.com';
const publicPaths = new Set([
  ...['es', 'fr', 'de', 'pt', 'zh', 'ja', 'ar'].map(code => `/${code}/sitemap`),
  '/', '/es/', '/fr/', '/de/', '/pt/', '/zh/', '/ja/', '/ar/', '/capability-statement.pdf', '/sitemap', '/sitemap.xml', '/robots.txt', '/social-preview.png', '/social-preview-v2.png', '/ues-emblem.png'
]);

export default {
  async scheduled(event, env) {
    if (env.ENVIRONMENT !== 'production') return;
    if (event.cron === HEALTH_CRON) return monitor(env, event.scheduledTime);
    if (event.cron === '*/5 * * * *') return reconcile(env, event.scheduledTime);
    throw new Error('Unexpected production cron trigger');
  },

  async fetch(request, env, ctx) {

    const url = new URL(request.url);

    const production = env.ENVIRONMENT === 'production';
    const canonicalSite = production && url.origin === canonical;
    const businessHost = canonicalSite ||
      (production && url.origin === 'https://www.universalenterprisesolutions.com');
    const read = request.method === 'GET' || request.method === 'HEAD';
    // Only redirect known public pages. Never forward POST bodies or newsletter tokens.
    const publicHost = ['universalenterprisesolutions.com', 'www.universalenterprisesolutions.com']
      .includes(url.host);
    const insight = /^\/insights(?:\/[a-z0-9-]+)?\/?$/.test(url.pathname);
    const page = insight && !url.pathname.endsWith('/') ? url.pathname + '/' : url.pathname === '/index.html' ? '/' :
      url.pathname === '/sitemap.html' ? '/sitemap' : url.pathname;
    if (production && publicHost && read &&
        (insight || publicPaths.has(page) || page === '/privacy' || page === '/privacy.html') &&
        (!canonicalSite || page !== url.pathname)) {
      const redirect = Response.redirect(canonical + page + url.search, 308);
      const headers = new Headers(redirect.headers);
      protect(headers, businessHost, url.pathname);
      return new Response(null, { status: 308, headers });
    }

    let response;

    if (read && canonicalSite && (insight || page === '/sitemap.xml')) {
      response = await archive(request,env,page);
    } else if (read && canonicalSite && url.pathname === '/robots.txt') {
      const rules = 'User-agent: *\nAllow: /\nSitemap: ' + canonical + '/sitemap.xml\n';
      response = new Response(request.method === 'HEAD' ? null : rules, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' }
      });
    } else if (url.pathname === '/api/capture') {

      if (request.method !== 'POST') {

        response = new Response(
          'Method not allowed',
          { status: 405 }
        );

      } else if (!businessHost || env.CAPTURE_ENABLED !== 'true') {

        response = new Response(
          'Capture not enabled',
          { status: 503 }
        );

      } else {

        response = await onRequestPost({
          request, ctx,
          env
        });

      }

    // Newsletter confirmation and unsubscribe

    } else if (
      url.pathname === '/newsletter/confirm' ||
      url.pathname === '/newsletter/unsubscribe'
    ) {

      response = businessHost
        ? await handleNewsletter(request, env)
        : new Response('Newsletter unavailable', {
            status: 503, headers: { 'Cache-Control': 'no-store' }
          });

    // Website pages and static assets

    } else {

      response = await env.ASSETS.fetch(request);

    }

    // Security and staging headers

    const headers = new Headers(response.headers);

    // Keep private routes, errors and all preview hosts out of search results.
    if (!canonicalSite || !read || !response.ok || (!insight && !publicPaths.has(url.pathname))) {
      headers.set('X-Robots-Tag', 'noindex, nofollow');
    }

    protect(headers, businessHost, url.pathname);

    if (!headers.has('Referrer-Policy')) {

      headers.set(
        'Referrer-Policy',
        'strict-origin-when-cross-origin'
      );

    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });

  }

};

// Scope HSTS to the production HTTPS host. Leave subdomains and preload out.
function protect(headers, businessHost, path) {
  const analytics = path === '/analytics-frame';
  if (businessHost && !headers.has('Strict-Transport-Security')) {
    headers.set('Strict-Transport-Security', 'max-age=2592000');
  }
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', analytics ? 'SAMEORIGIN' : 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Additional policies intersect with the stricter newsletter policy.
  headers.append('Content-Security-Policy', [
    analytics ? "frame-ancestors 'self'" : "frame-ancestors 'none'", "base-uri 'none'", "object-src 'none'",
    "form-action 'self'", "script-src-attr 'none'", "upgrade-insecure-requests"
  ].join('; '));
}
