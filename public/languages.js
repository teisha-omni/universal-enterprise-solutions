(() => {
  const menu = document.getElementById('languages');
  const links = [...menu.querySelectorAll('a')];
  const key = 'ues.language';
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const find = code => links.find(link => link.lang.split('-')[0] === code);
  const preferred = find(saved) || (navigator.languages || [])
    .filter(lang => !/^zh-(Hant|TW|HK|MO)/i.test(lang))
    .map(lang => find(lang.split('-')[0])).find(Boolean);
  function remember(link) {
    link.addEventListener('click', () => {
      try { localStorage.setItem(key, link.lang.split('-')[0]); } catch {}
    });
  }
  links.forEach(remember);
  if (preferred && !preferred.hasAttribute('aria-current') && location.pathname === '/') {
    const suggestion = preferred.cloneNode(true);
    suggestion.id = 'suggestion';
    suggestion.textContent += ' →';
    remember(suggestion);
    document.querySelector('header').append(suggestion);
    document.addEventListener('DOMContentLoaded', () => {
      const link = preferred.cloneNode(true);
      link.textContent += ' →';
      link.style.color = '#00568a';
      remember(link);
      document.getElementById('ues-options')?.prepend(link);
    }, { once: true });
  }
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('toggle', () => {
    const button = document.querySelector('.menu');
    if (menu.open) {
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
