(() => {
  const site = document.querySelector('#sv-site');
  const url = (profile.sacredSite || '').trim();
  if (/^https:\/\//i.test(url)) {
    Object.assign(site, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  } else {
    site.setAttribute('aria-disabled', 'true');
    site.querySelector('span').textContent = 'Сайт скоро';
  }
})();
