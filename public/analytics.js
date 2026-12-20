const id = 'G-RTGNHTWQ26';
const disabled = 'ga-disable-' + id;
const origin = 'https://universalenterprisesolutions.com';
let active = false;
let initialized = false;

function tag() {
  window.uesAnalyticsLayer.push(arguments);
}

function track(name) {
  if (active) tag('event', name, { send_to: id });
}

export const analytics = {
  start() {
    if (active || location.origin !== origin ||
        !['/', '/sitemap', '/privacy'].includes(location.pathname)) return;
    active = true;
    window[disabled] = false;
    if (initialized) return;
    initialized = true;
    window.uesAnalyticsLayer = [];
    tag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    tag('js', new Date());
    let source = '';
    try { source = new URL(document.referrer).origin; } catch { /* Direct visit */ }
    tag('config', id, {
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
    track('page_view');
    window.addEventListener('ues:lead', () => track('generate_lead'));
    window.addEventListener('ues:subscription-request', () => track('subscription_request'));
    document.addEventListener('click', event => {
      const link = event.target.closest?.('a[href]');
      if (link?.href === origin + '/capability-statement.pdf') track('capability_download_click');
    });
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id + '&l=uesAnalyticsLayer';
    document.head.append(script);
  },
  stop() {
    if (!active) return;
    active = false;
    window[disabled] = true;
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      for (const scope of ['', '; Domain=' + location.hostname]) {
        document.cookie = name + '=; Max-Age=0; Path=/; Secure' + scope;
      }
    }
  }
};
