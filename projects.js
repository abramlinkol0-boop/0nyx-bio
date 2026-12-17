(() => {
  const section = document.querySelector('#projects');
  const site = document.querySelector('#sv-site');
  const url = (profile.sacredSite || '').trim();
  if (/^https:\/\//i.test(url)) {
    Object.assign(site, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  } else {
    site.setAttribute('aria-disabled', 'true');
    site.querySelector('span').textContent = 'Сайт скоро';
  }
  // Короткое появление прямо на странице, один раз.
  const watch = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || document.querySelector('.page').hidden) return;
    section.classList.add('seen');
    watch.disconnect();
  }, { threshold: .05 });
  watch.observe(section);
})();

