function setLang(lang) {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang;
  var btn = document.getElementById('lang-toggle');
  btn.textContent = lang === 'de' ? 'EN' : 'DE';
  btn.setAttribute('aria-label', lang === 'de' ? 'EN, switch to English' : 'DE, auf Deutsch umschalten');
  document.querySelectorAll('[data-alt-en]').forEach(function(img) {
    if (!img.dataset.altDe) img.dataset.altDe = img.alt;
    img.alt = lang === 'de' ? img.dataset.altDe : img.dataset.altEn;
  });
}

setLang(document.documentElement.dataset.lang);
document.getElementById('lang-toggle').addEventListener('click', function() {
  var lang = document.documentElement.dataset.lang === 'de' ? 'en' : 'de';
  setLang(lang);
  try { localStorage.setItem('nouron-lang', lang); } catch(e) {}
});

// The legal notice is collapsed: open it whenever a link points to it
function openImpressum() {
  var details = document.querySelector('#impressum details');
  if (details && location.hash === '#impressum') details.open = true;
}
window.addEventListener('hashchange', openImpressum);
openImpressum();

document.addEventListener('DOMContentLoaded', function() {
  // Email + name: base64-encoded in HTML, assembled in JS only — never plain text in source
  document.querySelectorAll('.email-protect').forEach(function(el) {
    var addr = atob(el.dataset.eu) + '@' + atob(el.dataset.ed);
    el.innerHTML = '<a href="mailto:' + addr + '">' + addr + '</a>';
  });
  // Name obfuscation — base64 encoded parts
  document.querySelectorAll('.name-protect').forEach(function(el) {
    el.textContent = atob(el.dataset.fn) + ' ' + atob(el.dataset.ln);
  });
});

// Counts page views and clicks on "Play" with GoatCounter (see datenschutz.html).
// Own few lines instead of its script, which also reads the screen size: this reads and stores nothing on the device.
function count(params) {
  if (location.hostname !== 'nouron.de') return;
  params.rnd = Math.random().toString(36).slice(2, 7);
  navigator.sendBeacon('https://nouron.goatcounter.com/count?' + new URLSearchParams(params));
}
count({ p: location.pathname, r: document.referrer, t: document.title });
document.querySelectorAll('a[href="https://staging.nouron.de"]').forEach(function(link) {
  link.addEventListener('click', function() { count({ p: 'spiel-geoeffnet', t: 'Jetzt spielen', e: 'true' }); });
});
