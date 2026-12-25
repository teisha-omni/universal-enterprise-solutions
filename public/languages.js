(() => {
  const menu = document.getElementById('languages');
  const links = [...menu.querySelectorAll('a')];
  const key = 'ues.language';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const find = code => links.find(link => link.lang.split('-')[0] === code);
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  const preferred = find(saved) || languages
    .filter(lang => !/^zh-(Hant|TW|HK|MO)/i.test(lang))
    .map(lang => find(lang.toLowerCase().split('-')[0])).find(Boolean);
  const current = new URL(location.href);
  // English shares the entry URL. Keep an explicit fallback if storage is blocked.
  for (const link of links) {
    const target = new URL(link.href);
    target.search = current.search;
    target.searchParams.delete('lang');
    target.hash = current.hash;
    link.href = target.href;
    link.addEventListener('click', () => {
      const code = link.lang.split('-')[0];
      try { localStorage.setItem(key, code); }
      catch {
        if (code === 'en') {
          target.searchParams.set('lang', 'en');
          link.href = target.href;
        }
      }
    });
  }
  if (['/', '/sitemap'].includes(current.pathname) && current.searchParams.get('lang') !== 'en'
      && preferred && !preferred.hasAttribute('aria-current')) {
    location.replace(preferred.href);
    return;
  }
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('toggle', () => {
    const button = document.querySelector('.menu');
    if (menu.open && button) {
      document.getElementById('navigation').classList.remove('open');
      button.setAttribute('aria-expanded', 'false');
    }
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
})();
