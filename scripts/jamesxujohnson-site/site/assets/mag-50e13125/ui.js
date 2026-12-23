// Shared by the 3D and drawn places: which place this is, the top bar and the cards (change place, sign-up, links).
// Counting, cookies and the sign-up itself are in shared.js, which the plain pages use too.
// LINKS and LANGS are written in by build.py.
const LINKS = {"evenrift": "https://evenrift.com/", "youtube": "https://www.youtube.com/channel/UCiTKd2lKdDePRSkCI5q7zmA", "bluesky": "https://bsky.app/profile/jamesxujohnson.com", "x": "https://x.com/jamesxujohnson", "threads": "https://www.threads.com/@jamesxujohnson", "twitch": "https://www.twitch.tv/eveningado", "instagram": "https://www.instagram.com/evenrift", "tiktok": "https://www.tiktok.com/@evenrift", "discord": "https://discord.gg/hb7t4BkZm9", "reddit": "https://www.reddit.com/r/evenrift", "substack": "https://evenrift.substack.com/", "linkedin": "https://www.linkedin.com/in/jamesxujohnson", "github": "https://github.com/jamesxujohnson", "itch": "https://jamesxujohnson.itch.io/", "rpgst": "https://rpgstorytoolkit.com/?ref=8UVNVJ6F", "email": "mailto:hello@evenrift.com"}, LANGS = [["zh", "中文"], ["es", "Español"], ["de", "Deutsch"], ["pt", "Português"], ["hi", "हिन्दी"], ["ar", "العربية"], ["ja", "日本語"]], HINTS = {"zh": ["本站也有中文版。", "阅读中文版"], "es": ["Este sitio también está en español.", "Leer en español"], "de": ["Diese Seite gibt es auch auf Deutsch.", "Auf Deutsch lesen"], "pt": ["Este site também está em português.", "Ler em português"], "hi": ["यह साइट हिन्दी में भी है।", "हिन्दी में पढ़ें"], "ar": ["هذا الموقع متاح بالعربية أيضًا.", "اقرأ بالعربية"], "ja": ["このサイトは日本語でも読めます。", "日本語で読む"]};
const VIEWS = [['train', 'The last train', 'An empty carriage over the sea'], ['hill', 'The windy hill', 'One tree and long grass'], ['island', 'The PS2 island', 'The beach where it all began'], ['popup', 'The pop-up book', 'Each game folds out of the page'], ['water', 'Still water', 'A lake that mirrors the sky'], ['rain', 'Rain on the veranda', 'A lantern, and rain on the garden'], ['room', 'The quiet room', 'Long curtains in the wind'], ['road', 'The road', 'Drive past the games'], ['map', 'My influences', 'The games behind Evenrift, and how they connect']];
const WORLDS_AT_HOME = VIEWS.slice(0, 6).map(v => v[0]), pathOf = v => WORLDS_AT_HOME.includes(v) ? '/?place=' + v : '/' + v + '/';
// The home page opens in ?place=, else where this visitor was last time, else on the train
const here = window.PLACE || (() => {
  const asked = new URLSearchParams(location.search).get('place'), known = v => VIEWS.some(q => q[0] === v); let v = known(asked) ? asked : null;
  if (!v) { try { v = localStorage.getItem('jxj_place'); } catch { } if (!known(v)) v = 'train'; }
  if (!WORLDS_AT_HOME.includes(v)) { const q = new URLSearchParams(location.search); q.delete('place'); location.replace('/' + v + '/' + (q + '' ? '?' + q : '')); }
  return v;
})(), WORLD = here;
const goTo = v => { ev('place_change', { place: v, from: here }); try { localStorage.setItem('jxj_place', v); } catch { } location.href = pathOf(v); };

{ // the floating bubble: a picture and the name of this place, and the way to the others
  if (here === 'road' || here === 'map') document.body.classList.add('up', here);
  const name = VIEWS.find(q => q[0] === here)[1];
  document.body.insertAdjacentHTML('beforeend', `<button class="bub" data-open="dview" data-from="bubble" aria-label="You’re in: ${name}. Change place" title="Change place"><span>${name}</span><img src="v_${here}.jpg" alt=""></button>`);
}
{ // top bar
  const n = document.querySelector('.top b'); n.innerHTML = 'James<span class="sn"> Xu-Johnson</span>';
  document.querySelector('.top .sub').insertAdjacentHTML('beforebegin', '<button id="mute" class="mute"></button>');
  const m = document.getElementById('mute'), draw = on => { m.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); m.title = on ? 'Mute (M)' : 'Unmute (M)'; m.setAttribute('aria-keyshortcuts', 'M'); m.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${on ? '<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="m16 9.5 5 5m0-5-5 5"/>'}</svg><span>${on ? 'Mute' : 'Unmute'}</span>`; };
  draw(soundOn()); addEventListener('keydown', e => { if (e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, textarea')) m.click(); }); m.onclick = () => { const on = soundToggle(); draw(on); ev('sound_toggle', { on: on ? 'yes' : 'no' }); };
}

const out = (k, label, sec) => `<a href="${LINKS[k]}" data-sec="${sec}"${/^https/.test(LINKS[k]) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
const signup = `<form class="nl" novalidate action="https://evenrift.substack.com/subscribe" target="_blank" rel="noreferrer"><input type="email" name="email" autocomplete="email" placeholder="you@example.com" aria-label="Your email" maxlength="254"><button>Subscribe</button></form><p class="nm" role="status">Free. Leave whenever you like.</p>`;
document.body.insertAdjacentHTML('beforeend', `
<dialog id="dview" class="vw" aria-labelledby="hv"><button class="x" aria-label="Close">×</button><h2 id="hv">Where do you want to read?</h2><div class="vs">${VIEWS.map(([k, n, d]) => `<button data-v="${k}" aria-current="${k === here}"><img src="v_${k}.jpg" alt="" loading="lazy">${n}<small>${d}</small></button>`).join('')}</div><button class="pl" data-v="read">Plain pages, for slower devices</button></dialog>
<dialog id="dsub" aria-labelledby="hs"><button class="x" aria-label="Close">×</button><h2 id="hs">Send me the next one</h2><p>One story game worth keeping, why it matters, and how Evenrift is coming along.</p>${signup}<p class="sm">It comes from my Evenrift newsletter on Substack. <a href="/privacy.html">Privacy</a></p></dialog>
<dialog id="dfol" aria-labelledby="hf"><button class="x" aria-label="Close">×</button><h2 id="hf">Find me elsewhere</h2><div class="fl">
<div><h3>Making</h3>${out('evenrift', 'Evenrift, my game', 'projects')}${out('rpgst', 'RPG Story Toolkit', 'projects')}${out('itch', 'itch.io', 'projects')}${out('github', 'GitHub', 'projects')}<a href="/gear/" data-sec="me">Gear I use</a></div>
<div><h3>James</h3>${out('youtube', 'YouTube', 'me')}${out('bluesky', 'Bluesky', 'me')}${out('x', 'X', 'me')}${out('threads', 'Threads', 'me')}${out('twitch', 'Twitch', 'me')}${out('linkedin', 'LinkedIn', 'me')}${out('email', 'Email', 'me')}</div>
<div><h3>Evenrift</h3>${out('substack', 'Newsletter', 'evenrift')}${out('instagram', 'Instagram', 'evenrift')}${out('tiktok', 'TikTok', 'evenrift')}${out('discord', 'Discord', 'evenrift')}${out('reddit', 'Reddit', 'evenrift')}</div></div>
<p class="ft"><a href="/read/">Plain pages</a><a href="/privacy.html">Privacy</a><button data-cookies>Cookie choices</button>${LANGS.map(([c, n]) => `<a href="/${c}/" hreflang="${c}" lang="${c}">${n}</a>`).join('')}</p></dialog>
<dialog id="dart"><button class="x" aria-label="Close">×</button><div id="art"></div></dialog>`);

const show = (id, from = 'button') => { snd(id === 'dsub' || id === 'dart' ? 'paper' : 'tap'); document.getElementById(id).showModal(); if (id === 'dsub') ev('newsletter_open', { place: here, from }); if (id === 'dview') ev('view_picker_open', { place: here, from }); };
cookieBar(!['road', 'map'].includes(here));
document.addEventListener('click', e => {
  const t = e.target, v = t.closest('[data-v]'), o = t.closest('[data-open]');
  if (v) goTo(v.dataset.v); if (o) { if (o.closest('dialog')) o.closest('dialog').close(); show(o.dataset.open, o.dataset.from); }
  if (t.closest('.x') || t.tagName === 'DIALOG') t.closest('dialog').close();
  if (t.closest('[data-cookies]')) t.closest('dialog').close();
});

// A line under the top bar with one thing to do. It sits below the cookie question while that is open.
const tell = (id, text, label, act, attrs = '') => {
  if (document.querySelector('.tl')) return; document.body.insertAdjacentHTML('beforeend', `<div class="tl" role="status" ${attrs}><span>${text}</span><button>${label}</button><button aria-label="${id === 'lang' ? '×' : 'Close'}">×</button></div>`);
  const n = document.querySelector('.tl'), [go, no] = n.querySelectorAll('button'), ck = document.getElementById('cookie'), place = () => n.style.top = (ck.hidden ? 66 : ck.getBoundingClientRect().bottom + 8) + 'px';
  place(); new MutationObserver(place).observe(ck, { attributes: true }); addEventListener('resize', place); go.onclick = act; no.onclick = () => { n.remove(); ev('tip_close', { tip: id }); }; ev('tip_show', { tip: id });
};
// Called by the 3D places when they are still slow at their lightest
const slowNote = () => tell('slow', 'Running slowly on this device?', 'Read the plain version', () => goTo('read'));
{ // a visitor whose browser speaks another of the site's languages
  let had = 1; try { had = localStorage.getItem('jxj_lang'); } catch { } const l = (navigator.languages || []).map(x => x.slice(0, 2)).find(x => x === 'en' || HINTS[x]);
  const keepLang = v => { try { localStorage.setItem('jxj_lang', v); } catch { } };
  if (!had && l && l !== 'en') setTimeout(() => { tell('lang', HINTS[l][0], HINTS[l][1], () => { keepLang(l); location.href = '/' + l + '/'; }, `lang="${l}" dir="auto"`); document.querySelector('.tl button:last-child')?.addEventListener('click', () => keepLang('en')); }, 4000);
}
