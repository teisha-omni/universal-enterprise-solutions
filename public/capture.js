
const menu = document.querySelector('.menu');
const nav = document.querySelector('nav');

if (menu && nav) {
  menu.onclick = () => {
    const open = nav.classList.toggle('open');
    menu.setAttribute('aria-expanded', open);
  };

  nav.querySelectorAll('a').forEach(a => {
    a.onclick = () => {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
    };
  });
}

const params = new URLSearchParams(location.search);
const forms = document.querySelectorAll('form[data-kind]');
const widgets = new WeakMap();

window.initializeTurnstile = function () {
  forms.forEach(form => {
    if (widgets.has(form)) return;

    const container = document.createElement('div');
    container.className = 'turnstile-container';
    container.style.margin = '16px 0';

    const button = form.querySelector(
      'button[type="submit"], button:not([type])'
    );

    if (!button) return;

    button.before(container);

    const widgetId = window.turnstile.render(container, {
      sitekey: '0x4AAAAAAGyDam8xi5qmwPDS',
      theme: 'auto',
      appearance: 'interaction-only',
      action: form.dataset.kind
    });

    widgets.set(form, widgetId);
  });
};

forms.forEach(form => {
  let submissionId;
  form.addEventListener('submit', async e => {
    e.preventDefault();

    const status = form.querySelector('[role=status]');
    const button = form.querySelector(
      'button[type="submit"], button:not([type])'
    );

    if (!status || !button || button.disabled) return;

    const widgetId = widgets.get(form);

    if (!window.turnstile || widgetId === undefined) {
      status.textContent =
        'Security verification is loading. Please try again.';
      return;
    }

    const token = window.turnstile.getResponse(widgetId);

    if (!token) {
      status.textContent =
        'Please complete the security verification.';
      return;
    }

    button.disabled = true;
    status.textContent = 'Submitting…';

    const data = Object.fromEntries(new FormData(form));

    delete data['cf-turnstile-response'];

    data.kind = form.dataset.kind;
    if (data.kind === "lead" && window.crypto?.randomUUID) {
      submissionId ??= window.crypto.randomUUID();
      data.submissionId = submissionId;
    }
    data.turnstileToken = token;

    for (const k of [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'utm_term'
    ]) {
      data[k] = (params.get(k) || '').slice(0, 200);
    }

    data.referrer = document.referrer
      .split(/[?#]/)[0]
      .slice(0, 300);

    try {
      const response = await fetch('/api/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });

      if (!response.ok) throw new Error('Submission failed');

      const result = await response.json();

      if (!result.ok) throw new Error('Submission unconfirmed');

      status.textContent = data.kind === 'subscriber'
        ? 'Subscription request received.'
        : 'Thank you. Your inquiry has been received.';

      form.reset();
      submissionId = undefined;

      window.dataLayer?.push({
        event: data.kind === 'subscriber'
          ? 'subscription_request'
          : 'generate_lead'
      });

    } catch {
      status.textContent =
        'Submission unavailable. Please try again or contact UES directly. No submission was confirmed.';

    } finally {
      button.disabled = false;
      window.turnstile.reset(widgetId);
    }
  });

  // Only allow submission once the handler can prevent native navigation.
  form.querySelector('button[type="submit"]').disabled = false;
  form.querySelector('[data-form-fallback]').hidden = true;
});
