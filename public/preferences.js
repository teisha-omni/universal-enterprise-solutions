import { analytics } from './analytics.js';

// Only eligible production pages can start analytics after opt-in.
const enableGA4 = true;
export function preferences(adapter = null) {
  const key = 'ues.ga.v2';
  const eligible = adapter && location.origin === 'https://universalenterprisesolutions.com'
    && ['/', '/es/', '/fr/', '/de/', '/pt/', '/zh/', '/ja/', '/ar/', '/sitemap', ...['es','fr','de','pt','zh','ja','ar'].map(code => '/' + code + '/sitemap'), '/privacy'].includes(location.pathname);
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Privacy choices');
  panel.style.cssText = 'background:white;color:#142b45;text-align:center;padding:1rem;font:1rem/1.5 system-ui';
  panel.innerHTML = `
    <style>
      #ues-options button, #ues-manage {font:inherit;color:#142b45;background:white;border:1px solid #142b45;padding:.65rem 1rem;margin:.3rem;cursor:pointer}
      #ues-options button:focus-visible,#ues-manage:focus-visible {outline:3px solid #995400;outline-offset:2px}
      #ues-options {
        box-sizing:border-box;width:min(31rem,92vw);max-height:90dvh;overflow:auto;
        padding:clamp(1rem,4vw,1.75rem);margin:auto;text-align:left;
        background:white;color:#142b45;border:0;border-top:4px solid #b7985f;
        box-shadow:0 12px 48px #071b3033;overflow-wrap:anywhere
      }
      #ues-title {font:normal clamp(1.5rem,5vw,2rem)/1.15 Georgia,serif;letter-spacing:normal;margin:0}
      #ues-options p {font:1rem/1.5 system-ui;margin:.8rem 0;color:inherit}
      #ues-options [role=status] {font-weight:600}
      #ues-options div:not([hidden]) {display:flex;gap:.75rem;margin:1rem 0}
      #ues-options div button {flex:1;margin:0;background:#142b45;color:white;padding:.75rem .25rem}
      #ues-options div button:hover {background:#274a6c}
      #ues-options button {min-height:44px}
      #ues-options > button {float:right;margin:0}
      #ues-options > a {display:inline-block;line-height:44px;text-decoration:underline}
      #ues-options::backdrop {background:#142b4580}
      @media (max-width: 480px), (max-height: 640px) {
        #ues-options {width:min(31rem,96vw);max-height:96dvh;padding:.75rem;overscroll-behavior:contain}
        #ues-options p {margin:.45rem 0;line-height:1.35}
        #ues-options div:not([hidden]) {margin:.5rem 0;gap:.5rem}
        #ues-options div button {padding:.45rem .25rem}
        #ues-options > button {padding:.4rem .6rem}
      }
    </style>
    <button id="ues-manage" type="button">Manage preferences</button>
    <dialog id="ues-options" aria-labelledby="ues-title">
      <h2 id="ues-title">Analytics preferences</h2>
      <p class="ues-question">Allow Google Analytics cookies for up to 90 days to measure page visits, referrals, inquiry and newsletter requests and capability statement clicks?</p>
      <p class="ues-details">You can change your choice at any time. Cloudflare Web Analytics and security checks operate separately. Your choice does not affect forms or subscriptions.</p>
      <p role="status"></p>
      <div><button type="button">Accept</button><button type="button">Reject</button></div>
      <a href="/privacy" style="color:#00568a">Privacy notice</a>
      <button type="button">Close</button>
    </dialog>`;
  document.body.append(panel);
  const [manage, accept, reject, close] = panel.querySelectorAll('button');
  const dialog = panel.querySelector('dialog');
  const status = panel.querySelector('[role=status]');
  const labels = JSON.parse(document.body.dataset?.labels || '{}');
  if (labels.heading) {
    panel.setAttribute('aria-label', labels.heading);
    for (const [element, key] of [[manage,'manage'],[accept,'accept'],[reject,'reject'],[close,'close'],
      [dialog.querySelector('a'),'privacy'],[dialog.querySelector('h2'),'heading'],
      [dialog.querySelector('.ues-question'),'question'],[dialog.querySelector('.ues-details'),'details']]) {
      element.textContent = labels[key];
    }
  }
  manage.onclick = () => dialog.showModal();
  close.onclick = () => dialog.close();
  if (!eligible) {
    dialog.querySelector('.ues-question').hidden = true;
    dialog.querySelector('.ues-details').textContent = labels.details || 'Cloudflare Web Analytics and security checks operate separately.';
    status.textContent = labels.off || 'Google Analytics is off. No action is needed.';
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
    status.textContent = allowed ? labels.on || 'Google Analytics is on.' : labels.off || 'Google Analytics is off.';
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
      status.textContent = labels.error || 'Choice could not be saved. Analytics is off here. Clear site data to remove any previous choice.';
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
