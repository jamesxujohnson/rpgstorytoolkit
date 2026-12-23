// Shared by every page of the magazine, the plain ones too: what we count, the cookie choice and the newsletter.
// The page says where it is in `here`; plain pages in other languages bring their own words in window.TX.
// Analytics never carries anything a person typed. Does nothing if gtag is missing.
const ev = (name, params) => { try { if (typeof gtag === 'function') gtag('event', name, params || {}); } catch { } };
const TX = { bad: 'That email doesn’t look quite right.', wait: 'Signing you up…', done: 'You’re on the list. Look out for a welcome email from Substack.', more: 'One more step, your email is already filled in:', finish: 'finish on Substack', ck: 'This site counts visits with Google Analytics. Is a cookie for that all right?', privacy: 'Privacy', yes: 'Allow', no: 'No thanks', cookies: 'Cookie choices', ...window.TX };

const cookieBar = top => { // same key and events as the older site
  document.body.insertAdjacentHTML('beforeend', `<div class="ck${top ? ' tp' : ''}" id="cookie" role="region" aria-label="${TX.cookies}" hidden><p>${TX.ck} <a href="/privacy.html">${TX.privacy}</a></p><button data-ck="granted">${TX.yes}</button><button data-ck="denied">${TX.no}</button></div>`);
  const K = 'jamesxujohnson_consent', bar = document.getElementById('cookie'); let had = null;
  const room = () => document.body.style.setProperty('--ck', bar.offsetHeight + 'px'); addEventListener('resize', room); // the plain page lifts its cover words clear of the bar
  try { had = localStorage.getItem(K); } catch { }
  if (had !== 'granted' && had !== 'denied') setTimeout(() => { bar.hidden = false; room(); }, 2500);
  bar.addEventListener('click', e => { const v = e.target.dataset.ck; if (!v) return; try { localStorage.setItem(K, v); } catch { } if (typeof gtag === 'function') gtag('consent', 'update', { analytics_storage: v }); ev('consent_choice', { choice: v }); bar.hidden = true; room(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-cookies]')) { bar.hidden = false; room(); } });
};
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return;
  const h = a.getAttribute('href'), host = (h.split('/')[2] || '').replace(/^www\./, ''), p = { link_text: a.textContent.trim().slice(0, 30), section: a.dataset.sec || 'magazine' };
  if (/^mailto:/.test(h)) ev('contact_click', { section: p.section }); else if (host === 'evenrift.com') ev('click_evenrift', p); else if (host === 'rpgstorytoolkit.com') ev('click_rpgst', p); else if (/^https:/.test(h)) ev('social_click', { network: host, ...p });
});

// The newsletter: added through our own function, or finished on Substack's page if that says no
const SIGNUP = 'https://pkhqngaovzxvphtrpvdp.supabase.co/functions/v1/subscribe-newsletter', started = new Set();
const spot = f => f.closest('dialog') ? f.closest('dialog').id === 'dart' ? 'article' : 'card' : 'page';
document.addEventListener('focusin', e => { const f = e.target.closest && e.target.type === 'email' && e.target.closest('.nl'); if (f && !started.has(f)) { started.add(f); ev('newsletter_start', { form_location: spot(f), place: here }); } });
document.addEventListener('submit', async e => {
  const f = e.target.closest('.nl'); if (!f) return; e.preventDefault();
  const i = f.querySelector('input'), b = f.querySelector('button'), m = f.nextElementSibling, mail = i.value.trim(), p = { form_location: spot(f), place: here };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { m.textContent = TX.bad; ev('newsletter_error', { reason: 'invalid_email', ...p }); return i.focus(); }
  if (b.disabled) return; b.disabled = true; m.textContent = TX.wait; ev('newsletter_submit', p); const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000); let why = 'not_ok', ok = false;
  try { ok = (await (await fetch(SIGNUP, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: mail }), signal: stop.signal })).json()).ok === true; } catch { why = 'network'; }
  clearTimeout(timer); b.disabled = false;
  if (ok) { m.textContent = TX.done; i.value = ''; keep(''); if (typeof snd === 'function') snd('sent'); ev('generate_lead', { method: 'substack', ...p }); }
  else { const a = document.createElement('a'); a.href = 'https://evenrift.substack.com/subscribe?email=' + encodeURIComponent(mail); a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = TX.finish; m.textContent = TX.more + ' '; m.append(a); ev('newsletter_fallback', { method: 'substack', reason: why, ...p }); }
});
// Keep a half-typed address while this tab is open, and carry it between the forms
const keep = v => { try { if (v === undefined) return sessionStorage.getItem('em') || ''; sessionStorage.setItem('em', v); } catch { return ''; } };
document.addEventListener('input', e => { if (e.target.type === 'email') keep(e.target.value); });
const fill = () => document.querySelectorAll('input[type=email]').forEach(i => i.value = i.value || keep() || ''); document.addEventListener('click', () => setTimeout(fill)); setTimeout(fill);

if (typeof here !== 'undefined' && here === 'read') { // the plain pages have nothing else to run
  const lang = document.documentElement.lang; let why = null; try { why = sessionStorage.getItem('jxj_auto'); } catch { }
  cookieBar(false); ev('place_view', { place: here, lang }); if (why) ev('plain_auto', { reason: why });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-letter]')) { ev('newsletter_open', { place: here, from: 'button' }); setTimeout(() => document.querySelector('#letter input').focus({ preventScroll: true }), 700); }
    const v = e.target.closest('[data-v]'), l = e.target.closest('[data-lang]');
    if (v) { ev('place_change', { place: v.dataset.v, from: here }); try { localStorage.setItem('jxj_place', v.dataset.v); sessionStorage.removeItem('jxj_auto'); } catch { } }
    if (l) try { localStorage.setItem('jxj_lang', l.dataset.lang); } catch { }
  });
}
