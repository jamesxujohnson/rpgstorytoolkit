// Shared by every place: which place this is, the top bar, the cards (change view, sign-up, links), and what we count.
// LINKS and LANGS are written in by build.py.
const LINKS = {"evenrift": "https://evenrift.com/", "youtube": "https://www.youtube.com/channel/UCiTKd2lKdDePRSkCI5q7zmA", "bluesky": "https://bsky.app/profile/jamesxujohnson.com", "x": "https://x.com/jamesxujohnson", "threads": "https://www.threads.com/@jamesxujohnson", "twitch": "https://www.twitch.tv/eveningado", "instagram": "https://www.instagram.com/evenrift", "tiktok": "https://www.tiktok.com/@evenrift", "discord": "https://discord.gg/hb7t4BkZm9", "reddit": "https://www.reddit.com/r/evenrift", "substack": "https://evenrift.substack.com/", "linkedin": "https://www.linkedin.com/in/jamesxujohnson", "github": "https://github.com/jamesxujohnson", "itch": "https://jamesxujohnson.itch.io/", "rpgst": "https://rpgstorytoolkit.com/?ref=8UVNVJ6F", "email": "mailto:hello@evenrift.com"}, LANGS = [["zh", "中文"], ["es", "Español"], ["de", "Deutsch"], ["pt", "Português"], ["hi", "हिन्दी"], ["ar", "العربية"], ["ja", "日本語"]];
const VIEWS = [['train', 'The last train', 'An empty carriage over the sea'], ['hill', 'The windy hill', 'One tree and long grass'], ['island', 'The PS2 island', 'The beach where it all began'], ['popup', 'The pop-up book', 'Each game folds out of the page'], ['water', 'Still water', 'A lake that mirrors the sky'], ['rain', 'Rain on the veranda', 'A lantern, and rain on the garden'], ['room', 'The quiet room', 'Long curtains in the wind'], ['road', 'The road', 'Drive past the games'], ['map', 'The map', 'See how the games connect']];
const WORLDS_AT_HOME = VIEWS.slice(0, 6).map(v => v[0]), pathOf = v => WORLDS_AT_HOME.includes(v) ? '/?place=' + v : '/' + v + '/';
// Analytics never carries anything a person typed. Does nothing if gtag is missing.
const ev = (name, params) => { try { if (typeof gtag === 'function') gtag('event', name, params || {}); } catch { } };

// The home page opens in ?place=, else where this visitor was last time, else on the train
const here = window.PLACE || (() => {
  const asked = new URLSearchParams(location.search).get('place'), known = v => VIEWS.some(q => q[0] === v); let v = known(asked) ? asked : null;
  if (!v) { try { v = localStorage.getItem('jxj_place'); } catch { } if (!known(v)) v = 'train'; }
  if (!WORLDS_AT_HOME.includes(v)) { const q = new URLSearchParams(location.search); q.delete('place'); location.replace('/' + v + '/' + (q + '' ? '?' + q : '')); }
  return v;
})(), WORLD = here;
const goTo = v => { ev('place_change', { place: v, from: here }); if (v !== 'read') try { localStorage.setItem('jxj_place', v); } catch { } location.href = pathOf(v); };

{ // top bar
  const n = document.querySelector('.top b'); n.innerHTML = 'James<span class="sn"> Xu-Johnson</span>';
  document.querySelector('.top [data-open=dfol]').insertAdjacentHTML('beforebegin', '<button data-open="dview"><span class="sn">Change view</span><span class="ph">View</span></button>');
  document.querySelector('.top .sub').insertAdjacentHTML('beforebegin', '<button id="mute" class="mute"></button>');
  const m = document.getElementById('mute'), draw = on => { m.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); m.title = on ? 'Sound on' : 'Sound off'; m.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${on ? '<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="m16 9.5 5 5m0-5-5 5"/>'}</svg>`; };
  draw(soundOn()); m.onclick = () => { const on = soundToggle(); draw(on); ev('sound_toggle', { on: on ? 'yes' : 'no' }); };
}

const out = (k, label, sec) => `<a href="${LINKS[k]}" data-sec="${sec}"${/^https/.test(LINKS[k]) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
const signup = `<form class="nl" novalidate><input type="email" name="email" autocomplete="email" placeholder="you@example.com" aria-label="Your email" maxlength="254"><button>Subscribe</button></form><p class="nm" role="status">Free. Leave whenever you like.</p>`;
document.body.insertAdjacentHTML('beforeend', `
<dialog id="dview" class="vw" aria-labelledby="hv"><button class="x" aria-label="Close">×</button><h2 id="hv">Where do you want to read?</h2><div class="vs">${VIEWS.map(([k, n, d]) => `<button data-v="${k}" aria-current="${k === here}"><img src="v_${k}.jpg" alt="" loading="lazy">${n}<small>${d}</small></button>`).join('')}</div><button class="pl" data-v="read">Plain pages, for slower devices</button></dialog>
<dialog id="dsub" aria-labelledby="hs"><button class="x" aria-label="Close">×</button><h2 id="hs">Send me the next one</h2><p>One story game worth keeping, why it matters, and how Evenrift is coming along.</p>${signup}<p class="sm">It comes from my Evenrift newsletter on Substack. <a href="/privacy.html">Privacy</a></p></dialog>
<dialog id="dfol" aria-labelledby="hf"><button class="x" aria-label="Close">×</button><h2 id="hf">Find me elsewhere</h2><div class="fl">
<div><h3>Making</h3>${out('evenrift', 'Evenrift, my game', 'projects')}${out('rpgst', 'RPG Story Toolkit', 'projects')}${out('itch', 'itch.io', 'projects')}${out('github', 'GitHub', 'projects')}<a href="/gear/" data-sec="me">Gear I use</a></div>
<div><h3>James</h3>${out('youtube', 'YouTube', 'me')}${out('bluesky', 'Bluesky', 'me')}${out('x', 'X', 'me')}${out('threads', 'Threads', 'me')}${out('twitch', 'Twitch', 'me')}${out('linkedin', 'LinkedIn', 'me')}${out('email', 'Email', 'me')}</div>
<div><h3>Evenrift</h3>${out('substack', 'Newsletter', 'evenrift')}${out('instagram', 'Instagram', 'evenrift')}${out('tiktok', 'TikTok', 'evenrift')}${out('discord', 'Discord', 'evenrift')}${out('reddit', 'Reddit', 'evenrift')}</div></div>
<p class="ft"><a href="/read/">Plain pages</a><a href="/privacy.html">Privacy</a><button data-cookies>Cookie choices</button>${LANGS.map(([c, n]) => `<a href="/${c}/" hreflang="${c}" lang="${c}">${n}</a>`).join('')}</p></dialog>
<dialog id="dart"><button class="x" aria-label="Close">×</button><div id="art"></div></dialog>
<div class="ck" id="cookie" role="region" aria-label="Cookie choice" hidden><p>This site counts visits with Google Analytics. Is a cookie for that all right? <a href="/privacy.html">Privacy</a></p><button data-ck="granted">Allow</button><button data-ck="denied">No thanks</button></div>`);

const show = id => { snd(id === 'dsub' || id === 'dart' ? 'paper' : 'tap'); document.getElementById(id).showModal(); if (id === 'dsub') ev('newsletter_open', { place: here }); if (id === 'dview') ev('view_picker_open', { place: here }); };
{ // cookie choice: same key and events as before
  const K = 'jamesxujohnson_consent', bar = document.getElementById('cookie'); bar.classList.toggle('tp', !['road', 'map', 'read'].includes(here)); let had = null; try { had = localStorage.getItem(K); } catch { }
  if (had !== 'granted' && had !== 'denied') setTimeout(() => bar.hidden = false, 2500);
  bar.addEventListener('click', e => { const v = e.target.dataset.ck; if (!v) return; try { localStorage.setItem(K, v); } catch { } if (typeof gtag === 'function') gtag('consent', 'update', { analytics_storage: v }); ev('consent_choice', { choice: v }); bar.hidden = true; });
}
document.addEventListener('click', e => {
  const t = e.target, v = t.closest('[data-v]'), o = t.closest('[data-open]'), a = t.closest('a[href]');
  if (v) goTo(v.dataset.v); if (o) { if (o.closest('dialog')) o.closest('dialog').close(); show(o.dataset.open); }
  if (t.closest('.x') || t.tagName === 'DIALOG') t.closest('dialog').close();
  if (t.closest('[data-cookies]')) { t.closest('dialog').close(); document.getElementById('cookie').hidden = false; }
  if (a) { const h = a.getAttribute('href'), host = (h.split('/')[2] || '').replace(/^www\./, ''), p = { link_text: a.textContent.trim().slice(0, 30), section: a.dataset.sec || 'magazine' }; if (/^mailto:/.test(h)) ev('contact_click', { section: p.section }); else if (host === 'evenrift.com') ev('click_evenrift', p); else if (host === 'rpgstorytoolkit.com') ev('click_rpgst', p); else if (/^https:/.test(h)) ev('social_click', { network: host, ...p }); }
});

// The newsletter: added through our own function, or finished on Substack's page if that says no
const SIGNUP = 'https://pkhqngaovzxvphtrpvdp.supabase.co/functions/v1/subscribe-newsletter', started = new Set();
const spot = f => f.closest('dialog') ? f.closest('dialog').id === 'dart' ? 'article' : 'card' : 'page';
document.addEventListener('focusin', e => { const f = e.target.closest && e.target.type === 'email' && e.target.closest('.nl'); if (f && !started.has(f)) { started.add(f); ev('newsletter_start', { form_location: spot(f), place: here }); } });
document.addEventListener('submit', async e => {
  const f = e.target.closest('.nl'); if (!f) return; e.preventDefault();
  const i = f.querySelector('input'), b = f.querySelector('button'), m = f.nextElementSibling, mail = i.value.trim(), p = { form_location: spot(f), place: here };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { m.textContent = 'That email doesn’t look quite right.'; ev('newsletter_error', { reason: 'invalid_email', ...p }); return i.focus(); }
  if (b.disabled) return; b.disabled = true; m.textContent = 'Signing you up…'; ev('newsletter_submit', p); const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000); let why = 'not_ok', ok = false;
  try { ok = (await (await fetch(SIGNUP, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: mail }), signal: stop.signal })).json()).ok === true; } catch { why = 'network'; }
  clearTimeout(timer); b.disabled = false;
  if (ok) { m.textContent = 'You’re on the list. Look out for a welcome email from Substack.'; i.value = ''; keep(''); snd('sent'); ev('generate_lead', { method: 'substack', ...p }); }
  else { const a = document.createElement('a'); a.href = 'https://evenrift.substack.com/subscribe?email=' + encodeURIComponent(mail); a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = 'finish on Substack'; m.textContent = 'One more step: '; m.append(a, '. Your email is already filled in.'); ev('newsletter_fallback', { method: 'substack', reason: why, ...p }); }
});
// Keep a half-typed address while this tab is open, and carry it between the forms
const keep = v => { try { if (v === undefined) return sessionStorage.getItem('em') || ''; sessionStorage.setItem('em', v); } catch { return ''; } };
document.addEventListener('input', e => { if (e.target.type === 'email') keep(e.target.value); });
const fill = () => document.querySelectorAll('input[type=email]').forEach(i => i.value = i.value || keep() || ''); document.addEventListener('click', () => setTimeout(fill)); setTimeout(fill);
