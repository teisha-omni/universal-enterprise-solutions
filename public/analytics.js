const id = 'G-RTGNHTWQ26';
const disabled = 'ga-disable-' + id;
const origin = 'https://universalenterprisesolutions.com';
let active = false;
let frame, listeners;
let viewed = false;

function tag() {
  window.uesAnalyticsLayer.push(arguments);
}

function track(name) {
  if (active) tag('event', name, { send_to: id });
}

export const analytics = {
  start() {
    if (active || location.origin !== origin ||
        !['/', '/es/', '/fr/', '/de/', '/pt/', '/zh/', '/ja/', '/ar/', '/sitemap', ...['es','fr','de','pt','zh','ja','ar'].map(code => '/' + code + '/sitemap'), '/privacy'].includes(location.pathname)) return;
    active = true;
    window[disabled] = false;
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.referrerPolicy = 'no-referrer';
    window.uesAnalyticsLayer = [];
    tag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    let source = '';
    try { source = new URL(document.referrer).origin; } catch { /* Direct visit */ }
    // Apply defaults before js so the first hit also uses the clean URL and expiry.
    tag('set', {
      send_page_view: false,
      page_location: origin + location.pathname,
      page_referrer: source,
      page_title: location.pathname,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'none',
      cookie_path: '/',
      cookie_expires: 7776000,
      cookie_update: false
    });
    tag('js', new Date());
    tag('config', id, { send_page_view: false });
    if (!viewed) track('page_view');
    viewed = true;
    listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener('ues:lead', () => track('generate_lead'), { signal });
    window.addEventListener('ues:subscription-request', () => track('subscription_request'), { signal });
    document.addEventListener('click', event => {
      const link = event.target.closest?.('a[href]');
      if (link?.href === origin + '/capability-statement.pdf') track('capability_download_click');
    }, { signal });
    // Removing this browsing context cancels pending tag timers on withdrawal.
    frame.src = '/analytics-frame';
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument;
      if (doc?.URL !== frame.src) return;
      frame.contentWindow.uesAnalyticsLayer = window.uesAnalyticsLayer;
      const script = doc.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id + '&l=uesAnalyticsLayer';
      doc.head.append(script);
    }, { once: true, signal });
    document.body.append(frame);
  },
  stop() {
    if (!active) return;
    active = false;
    window[disabled] = true;
    listeners.abort();
    frame.contentWindow[disabled] = true;
    frame.remove();
    frame = null;
    delete window.uesAnalyticsLayer;
    listeners = null;
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      for (const scope of ['', '; Domain=' + location.hostname]) {
        document.cookie = name + '=; Max-Age=0; Path=/; Secure' + scope;
      }
    }
  }
};
