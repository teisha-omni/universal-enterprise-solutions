
import { onRequestPost } from './capture.js';
import { handleNewsletter } from './newsletter.js';

export default {

  async fetch(request, env) {

    const url = new URL(request.url);

    let response;

    // Business inquiry and subscriber capture

    if (url.pathname === '/api/capture') {

      if (request.method !== 'POST') {

        response = new Response(
          'Method not allowed',
          { status: 405 }
        );

      } else if (env.CAPTURE_ENABLED !== 'true') {

        response = new Response(
          'Capture not enabled',
          { status: 503 }
        );

      } else {

        response = await onRequestPost({
          request,
          env
        });

      }

    // Newsletter confirmation and unsubscribe

    } else if (
      url.pathname === '/newsletter/confirm' ||
      url.pathname === '/newsletter/unsubscribe'
    ) {

      response = await handleNewsletter(
        request,
        env
      );

    // Website pages and static assets

    } else {

      response = await env.ASSETS.fetch(request);

    }

    // Security and staging headers

    const headers = new Headers(response.headers);

    headers.set(
      'X-Robots-Tag',
      'noindex, nofollow'
    );

    headers.set(
      'X-Content-Type-Options',
      'nosniff'
    );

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
