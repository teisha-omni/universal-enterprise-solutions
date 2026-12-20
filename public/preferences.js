import { analytics } from './analytics.js';

// Enable only after stream settings and updated disclosures are approved.
const enableGA4 = false;
export function preferences(adapter = null) {
  const key = 'ues.ga.v2';
  const eligible = adapter && location.origin === 'https://universalenterprisesolutions.com'
    && ['/', '/sitemap', '/privacy'].includes(location.pathname);
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Privacy choices');
  panel.style.cssText = 'background:white;color:#142b45;text-align:center;padding:1rem;font:1rem/1.5 system-ui';
  panel.innerHTML = `
    <style>
      #ues-options button, #ues-manage {font:inherit;color:#142b45;background:white;border:1px solid #142b45;padding:.65rem 1rem;margin:.3rem;cursor:pointer}
      #ues-options button:focus-visible,#ues-manage:focus-visible {outline:3px solid #995400;outline-offset:2px}
      #ues-options {max-width:min(28rem,85vw);padding:1rem;background:white;color:#142b45;border:0}
      #ues-options::backdrop {background:#142b4580}
    </style>
    <button id="ues-manage" type="button">Manage preferences</button>
    <dialog id="ues-options" aria-labelledby="ues-title">
      <h2 id="ues-title">Analytics preferences</h2>
      <p>Allow Google Analytics cookies for up to 90 days to measure page visits, referrals, inquiry and newsletter requests and capability statement clicks? You can change your choice below at any time. Cloudflare Web Analytics and security checks operate separately. Your choice does not affect forms or subscriptions.</p>
      <p role="status"></p>
      <div><button type="button">Accept</button><button type="button">Reject</button></div>
      <a href="/privacy" style="color:#00568a">Privacy notice</a>
      <button type="button">Close</button>
    </dialog>`;
  document.body.append(panel);
  const [manage, accept, reject, close] = panel.querySelectorAll('button');
  const dialog = panel.querySelector('dialog');
  const status = panel.querySelector('[role=status]');
  manage.onclick = () => dialog.showModal();
  close.onclick = () => dialog.close();
  if (!eligible) {
    status.textContent = 'Google Analytics is off. No action is needed.';
    accept.parentElement.hidden = true;
    return;
  }

  let active = false;
  let blocked = false;
  function apply(choice) {
    const allowed = choice === 'yes';
    if (allowed !== active) {
      active = allowed;
      if (allowed) adapter.start();
      else adapter.stop();
    }
    status.textContent = allowed ? 'Google Analytics is on.' : 'Google Analytics is off.';
  }
  function read() {
    if (blocked) return null;
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function save(choice) {
    try {
      localStorage.setItem(key, choice);
      blocked = false;
    } catch {
      blocked = true;
      apply(null);
      status.textContent = 'Choice could not be saved. Analytics is off here. Clear site data to remove any previous choice.';
      return;
    }
    apply(choice);
    dialog.close();
  }
  accept.onclick = () => save('yes');
  reject.onclick = () => save('no');
  window.addEventListener('storage', () => apply(read()));
  window.addEventListener('pageshow', () => apply(read()));
  const choice = read();
  apply(choice);
  if (location.pathname !== '/privacy' && choice !== 'yes' && choice !== 'no') manage.click();
}

preferences(enableGA4 ? analytics : null);
