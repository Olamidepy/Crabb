import { CONFIG, CLANS, CRABS } from './config.js';
import { LEVELS } from './scene/game.js';
import { drawCard } from './ui/card.js';
import { crabPortrait } from './ui/portraits.js';
import * as api from './ui/api.js';

const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('crabb_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('crabb_' + k, JSON.stringify(v)); } catch { /* blocked */ } },
};
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// ---------------- state ----------------
const params = new URLSearchParams(location.search);
if (params.get('ref')) store.set('referrer', params.get('ref').slice(0, 12));

const state = {
  handle: store.get('handle', ''),
  wallet: store.get('wallet', ''),
  tasks: store.get('tasks', {}),
  clanId: store.get('clan', CLANS[0].id),
  joined: store.get('joined', null),
  total: 0,
};
const clan = () => CLANS.find((c) => c.id === state.clanId) || CLANS[0];
const cleanHandle = (h) => (h || '').trim().replace(/^@/, '');
const handleOk = (h) => /^[A-Za-z0-9_]{1,15}$/.test(h);
const walletOk = (w) => /^0x[0-9a-fA-F]{40}$/.test((w || '').trim());
const taskCount = () => Object.values(state.tasks).filter((v) => v === 'done').length;
const hash = (s) => { let h = 7; for (const c of s.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const NAMES = ['Snapper', 'Pinchy', 'Scuttle', 'Clawdia', 'Shellby', 'Nipper', 'Sidestep', 'Bubbles', 'Hexy', 'Dusk'];
const crabName = (h) => NAMES[hash(h || 'crabb') % NAMES.length];
const xp = () => taskCount() * 50 + (state.joined ? 100 + (state.joined.invites || 0) * 25 : 0);

// ---------------- copy from config ----------------
$('#heroChain').textContent = `Season 0 · ${CONFIG.chain}`;
$('#heroMints').textContent = `${CONFIG.freeMints} crabs mint free`;
$('#walletTitle').textContent = `${CONFIG.chain} wallet`;
$('#planToken').textContent = `Token on ${CONFIG.launchpad}`;
$('#planTokenText').textContent = `The token launches through ${CONFIG.launchpad} on ${CONFIG.chain}. The nest hears the time first, then the game opens.`;
$('#planMint').textContent = `The crab collection mints on ${CONFIG.chain}. ${CONFIG.freeMints} go free to the nest, then holder and public phases.`;
$('#mintTotal').dataset.count = CONFIG.freeMints;
$('#mintTotal').textContent = CONFIG.freeMints;
$('#xLink').href = `https://x.com/${CONFIG.xHandle}`;
{
  const items = [`${CONFIG.freeMints} free mints`, `Built on ${CONFIG.chain}`, 'Game reveal soon', 'Season 0 waitlist', 'Five islands', 'Hunt. Dodge. Survive.'];
  const run = items.map((t) => `<span>${t}</span><i class="ticker__hex"></i>`).join('');
  $('#ticker').innerHTML = run + run;
}

// ---------------- 3D scene ----------------
let scene = null;
const line1 = $('#line1'), line2 = $('#line2');
try {
  const { createScene } = await import('./scene/index.js');
  scene = createScene($('#world'), {
    reducedMotion: reduced,
    hooks: {
      onIntroTime(t) {
        line1.classList.toggle('on', t > 1.6 && t < 4.4);
        line2.classList.toggle('on', t > 4.8 && t < 7.6);
      },
      onTitle() { document.body.classList.add('titled'); },
      onIntroEnd: openPage,
    },
  });
  scene.setClan(clan());
} catch (err) {
  console.warn('3D scene unavailable', err);
  document.body.classList.add('no-webgl');
}

// ---------------- gate + intro ----------------
// "Enter Crabb" starts the same intro as the game, with sound. Skip any time.
const gate = $('#gate'), intro = $('#intro');
function enter() {
  if (!document.body.classList.contains('gating') || !gate.classList.contains('is-ready')) return;
  gate.classList.add('is-leaving');
  setTimeout(() => { gate.hidden = true; }, 600);
  if (!scene) return openPage();
  intro.hidden = false;
  scene.setVolume(volume / 100);
  scene.sound(soundOn);
  scene.playIntro();
}
let opened = false;
function openPage() {
  if (opened) return;
  opened = true;
  intro.hidden = true;
  gate.hidden = true;
  document.body.classList.add('titled');
  document.body.classList.remove('gating');
  document.body.classList.add('live');
  store.set('seen', true);
  requestAnimationFrame(updateShot);
}
$('#enter').addEventListener('click', enter);
$('#skip').addEventListener('click', () => (scene ? scene.skipIntro() : openPage()));
addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') return;
  if (!gate.hidden && document.activeElement?.id !== 'enter') { e.preventDefault(); enter(); }
  else if (!intro.hidden) { e.preventDefault(); scene?.skipIntro(); }
});
// Let the fonts land before the button appears.
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]).then(() => gate.classList.add('is-ready'));

// ---------------- sound + settings ----------------
let soundOn = store.get('sound', true);
let volume = store.get('volume', 70);
const soundSwitch = $('#soundSwitch'), volumeIn = $('#volume');
function setSound(on) {
  soundOn = on;
  store.set('sound', on);
  if (!document.body.classList.contains('gating')) scene?.sound(on);
  soundSwitch.setAttribute('aria-checked', String(on));
  volumeIn.disabled = !on;
}
function setVolume(v) {
  volume = v;
  store.set('volume', v);
  scene?.setVolume(v / 100);
}
volumeIn.value = volume;
soundSwitch.setAttribute('aria-checked', String(soundOn));
volumeIn.disabled = !soundOn;
soundSwitch.addEventListener('click', () => { setSound(!soundOn); toast(soundOn ? 'Sound on' : 'Sound off'); });
volumeIn.addEventListener('input', () => setVolume(+volumeIn.value));

const settingsBtn = $('#settingsBtn'), settingsPanel = $('#settingsPanel');
function openSettings(open) {
  settingsPanel.hidden = !open;
  settingsBtn.setAttribute('aria-expanded', String(open));
}
settingsBtn.addEventListener('click', (e) => { e.stopPropagation(); openSettings(settingsPanel.hidden); });
document.addEventListener('click', (e) => { if (!settingsPanel.hidden && !e.target.closest('.settings')) openSettings(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !settingsPanel.hidden) { openSettings(false); settingsBtn.focus(); } });

// ---------------- clans, crabs, islands ----------------
function applyClan(id, announce) {
  state.clanId = id;
  store.set('clan', id);
  scene?.setClan(clan());
  document.querySelectorAll('[data-clan]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.clan === id)));
  renderCard();
  if (announce) toast(`${clan().name} shell is on the crab`);
}
function chip(c) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.clan = c.id;
  b.setAttribute('aria-pressed', 'false');
  b.setAttribute('aria-label', c.name);
  b.innerHTML = `<span class="chip__sw"><i style="background:${c.shell}"></i><i style="background:${c.dark}"></i></span>`;
  b.addEventListener('click', () => applyClan(c.id));
  return b;
}
CLANS.forEach((c) => $('#clanChips').append(chip(c)));

const crabGrid = $('#crabGrid');
CRABS.forEach((d) => {
  const c = CLANS.find((x) => x.id === d.clan);
  const el = document.createElement('article');
  el.className = 'crab reveal';
  el.style.setProperty('--glow', c.glow);
  const src = crabPortrait(c, { crowned: d.crown, pose: -0.35 });
  el.innerHTML = `
    <div class="crab__img">
      ${src ? `<img src="${src}" alt="${d.name}: ${d.traits}" width="320" height="320">` : ''}
      <span class="tag ${d.tier === 'Legend' ? 'tag--gold' : d.tier === 'Rare' ? 'tag--violet' : 'tag--plain'}">${d.tier}</span>
      <span class="crab__num">#${d.num}</span>
    </div>
    <div class="crab__stripe"><i style="background:${c.shell}"></i><i style="background:${c.dark}"></i></div>
    <div class="crab__body"><h3>${d.name}</h3><span class="crab__clan">${c.name}</span><p>${d.traits}</p></div>`;
  crabGrid.append(el);
});
['Violet Clan', 'Gold Clan', 'Ghost Clan'].forEach((name) => {
  const c = CLANS.find((x) => x.name === name);
  const el = document.createElement('article');
  el.className = 'crab crab--locked reveal';
  el.innerHTML = `
    <div class="crab__img"><span class="crab__q" aria-hidden="true">?</span><span class="tag tag--outline">Classified</span></div>
    <div class="crab__stripe"><i style="background:${c.shell}"></i><i style="background:${c.dark}"></i></div>
    <div class="crab__body"><h3>Reveal soon</h3><span class="crab__clan">${c.name}</span><p>A new crab drops with each waitlist milestone.</p></div>`;
  crabGrid.append(el);
});

const clanGrid = $('#clanGrid');
CLANS.forEach((c) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'clan reveal';
  b.dataset.clan = c.id;
  b.setAttribute('aria-pressed', 'false');
  const home = c.id === 'gold' || c.id === 'ghost' ? 'Special clan' : `From ${LEVELS[c.island].name}`;
  b.innerHTML = `
    <span class="clan__sw"><i style="background:${c.shell}"></i><i style="background:${c.dark}"></i><i style="background:${c.glow}"></i></span>
    <span class="clan__body"><b>${c.name}</b><small>${home} · tap to try it on</small></span>`;
  b.addEventListener('click', () => applyClan(c.id, true));
  clanGrid.append(b);
});

const HAZARDS = [
  ['Crumbling ground', 'One vulture'],
  ['Toxic tide', 'Two vultures', 'Holes in the board'],
  ['Sliding ice', 'Bigger board', 'Two vultures'],
  ['Hunting pair of vultures', 'Toxic tide', 'Broken board'],
  ['Lava vents', 'Three vultures', 'The final island'],
];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
$('#islandList').innerHTML = LEVELS.map((l, i) => `
  <div class="island-shot" data-shot="island${i}">
    <article class="island reveal" style="--accent:${hex(l.accent)}">
      <span class="label">Island ${i + 1} of ${LEVELS.length}</span>
      <h3>${l.name}</h3>
      <p>${l.tagline}</p>
      <ul>${HAZARDS[i].map((h) => `<li>${h}</li>`).join('')}</ul>
      <span class="island__goal">Goal ${l.goal} for a star</span>
    </article>
  </div>`).join('');

// ---------------- nest count ----------------
function renderCount() {
  const el = $('#heroCount');
  el.hidden = !state.total;
  el.textContent = `${state.total.toLocaleString()} ${state.total === 1 ? 'crab' : 'crabs'} in the nest`;
}
api.getStats().then((s) => { state.total = s.total || 0; renderCount(); });

// ---------------- join flow ----------------
const handleIn = $('#handle'), walletIn = $('#wallet');
handleIn.value = state.handle;
walletIn.value = state.wallet;

const TASKS = [
  { id: 'follow', label: `Follow @${CONFIG.xHandle}`, hint: 'Opens X in a new tab', href: `https://x.com/intent/follow?screen_name=${CONFIG.xHandle}` },
  { id: 'repost', label: 'Repost the launch post', hint: 'The pinned post', href: CONFIG.pinnedPostUrl },
  { id: 'reply', label: 'Comment on the launch post', hint: 'Drop a comment on the pinned post', href: CONFIG.pinnedPostUrl },
  { id: 'notify', label: 'Turn on notifications', hint: 'So you catch the game reveal', href: `https://x.com/${CONFIG.xHandle}` },
];
const tasksEl = $('#tasks');
TASKS.forEach((t) => {
  const a = document.createElement('a');
  a.className = 'task';
  a.href = t.href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.dataset.id = t.id;
  a.innerHTML = `<span class="task__txt"><b>${t.label}</b><small>${t.hint}</small></span><span class="task__go"></span>`;
  a.addEventListener('click', () => {
    if (state.tasks[t.id] === 'done') return;
    state.tasks[t.id] = 'checking';
    renderTasks();
    setTimeout(() => { state.tasks[t.id] = 'done'; store.set('tasks', state.tasks); renderTasks(); validate(); renderCard(); }, 2500);
  });
  tasksEl.append(a);
});
function renderTasks() {
  tasksEl.querySelectorAll('.task').forEach((a) => {
    const st = state.tasks[a.dataset.id] || 'todo';
    a.dataset.state = st;
    a.querySelector('.task__go').textContent = st === 'done' ? 'Done' : st === 'checking' ? 'Checking' : 'Go';
  });
  $('#taskCount').textContent = taskCount();
  $('#step2').classList.toggle('is-done', taskCount() === 4);
}

let avatarTimer = 0;
function updateAvatar() {
  const h = cleanHandle(handleIn.value);
  const box = $('#avatar'), img = $('#avatarImg');
  clearTimeout(avatarTimer);
  if (!handleOk(h)) { box.hidden = true; return; }
  avatarTimer = setTimeout(() => {
    img.onload = () => { box.hidden = false; box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); renderCard(); };
    img.onerror = () => { box.hidden = true; };
    img.src = `https://unavatar.io/x/${encodeURIComponent(h)}?fallback=false`;
  }, 450);
}

function validate() {
  const h = cleanHandle(handleIn.value);
  const w = walletIn.value.trim();
  const hHint = $('#handleHint'), wHint = $('#walletHint');
  const hGood = handleOk(h), wGood = walletOk(w);
  hHint.className = 'hint' + (h && !hGood ? ' is-bad' : hGood ? ' is-ok' : '');
  hHint.textContent = !h ? 'Letters, numbers and underscores. Your X picture pops up when we find you.' : hGood ? 'Looks good.' : 'X usernames use letters, numbers and underscores, up to 15 characters.';
  wHint.className = 'hint' + (w && !wGood ? ' is-bad' : wGood ? ' is-ok' : '');
  wHint.textContent = !w ? 'Paste the address that starts with 0x. No signature needed.' : wGood ? 'Address looks right.' : 'That isn’t a full address yet. It should start with 0x and be 42 characters.';
  $('#step1').classList.toggle('is-done', hGood);
  $('#step3').classList.toggle('is-done', wGood);
  $('#step1 [data-state]').textContent = hGood ? 'READY' : '';
  $('#step3 [data-state]').textContent = wGood ? 'READY' : '';
  const ready = hGood && wGood && taskCount() === 4;
  const claim = $('#claimBtn');
  claim.disabled = !ready || !!state.joined;
  $('#claimHint').textContent = state.joined ? `You’re in the nest at position ${state.joined.position}. Share your card to climb.` : ready ? 'Ready when you are.' : 'Finish all three steps to unlock.';
  $('#claimHint').className = 'hint' + (state.joined || ready ? ' is-ok' : '');
  return ready;
}

let cardTimer = 0;
function renderCard() {
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => {
    const h = cleanHandle(handleIn.value);
    drawCard($('#card'), {
      handle: handleOk(h) ? h : '',
      avatarUrl: handleOk(h) ? `https://unavatar.io/x/${encodeURIComponent(h)}?fallback=false` : null,
      clan: clan(),
      portrait: crabPortrait(clan(), { crowned: clan().id === 'gold', pose: 0.3 }),
      crabName: crabName(h),
      chain: CONFIG.chain,
      slot: state.joined ? String(state.joined.position).padStart(4, '0') : String(1000 + (hash(h || 'c') % 9000)),
      position: state.joined?.position,
      joined: !!state.joined,
      tasks: taskCount(),
      xp: xp(),
    });
  }, 120);
  $('#cardStatus').textContent = state.joined ? 'In the nest' : 'Preview';
  $('#cardStatus').classList.toggle('is-on', !!state.joined);
  const refUrl = state.joined ? `${CONFIG.siteUrl}/?ref=${state.joined.ref}` : CONFIG.siteUrl;
  const text = state.joined
    ? `I'm #${state.joined.position} in the @${CONFIG.xHandle} nest. Hunt, dodge, survive. ${CONFIG.freeMints} crabs mint free:`
    : `Claiming my crab in the @${CONFIG.xHandle} nest. Hunt, dodge, survive:`;
  $('#shareBtn').href = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(refUrl)}`;
  $('#me').hidden = !state.joined;
  $('#refBox').hidden = !state.joined;
  if (state.joined) {
    $('#mePos').textContent = state.joined.position;
    $('#meXp').textContent = xp();
    $('#meInv').textContent = state.joined.invites || 0;
    $('#refLink').value = refUrl;
  }
}

handleIn.addEventListener('input', () => {
  state.handle = cleanHandle(handleIn.value);
  store.set('handle', state.handle);
  updateAvatar(); validate(); renderCard();
});
walletIn.addEventListener('input', () => {
  state.wallet = walletIn.value.trim();
  store.set('wallet', state.wallet);
  validate();
});

$('#claimBtn').addEventListener('click', async () => {
  if (!validate()) return;
  const btn = $('#claimBtn');
  btn.disabled = true;
  btn.querySelector('span').textContent = 'Claiming…';
  try {
    const res = await api.join({
      handle: cleanHandle(handleIn.value),
      wallet: walletIn.value.trim(),
      clan: state.clanId,
      tasks: Object.keys(state.tasks).filter((k) => state.tasks[k] === 'done'),
      ref: store.get('referrer', null),
    });
    state.joined = res;
    state.total = Math.max(state.total, res.total || 0);
    store.set('joined', res);
    renderCount(); renderCard(); validate();
    btn.querySelector('span').textContent = 'In the nest';
    toast(`You're #${res.position} in the nest`);
    scene?.goal();
    $('#card').classList.remove('pop'); void $('#card').offsetWidth; $('#card').classList.add('pop');
  } catch (e) {
    btn.querySelector('span').textContent = 'Claim my crab';
    btn.disabled = false;
    $('#claimHint').textContent = e.message || 'Couldn’t reach the nest. Try again in a moment.';
    $('#claimHint').className = 'hint is-bad';
  }
});

// Card actions
function cardBlob() { return new Promise((r) => $('#card').toBlob(r, 'image/png')); }
$('#copyBtn').addEventListener('click', async () => {
  try {
    const blob = await cardBlob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast('Card copied. Paste it into your post.');
  } catch {
    toast('Copy isn’t supported here. Use Save instead.');
  }
});
$('#saveBtn').addEventListener('click', async () => {
  try {
    const blob = await cardBlob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `crabb-${cleanHandle(handleIn.value) || 'crab'}.png`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch {
    toast('Couldn’t save the image. Try a screenshot.');
  }
});
$('#refCopy').addEventListener('click', async () => {
  const input = $('#refLink');
  try { await navigator.clipboard.writeText(input.value); toast('Invite link copied'); }
  catch { input.select(); toast('Press Ctrl+C to copy'); }
});

// ---------------- toast ----------------
let toastT = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------------- camera shots per section ----------------
// The section nearest the middle of the screen picks the camera shot.
const shotEls = [...document.querySelectorAll('[data-shot]')];
let lastShot = '';
function updateShot() {
  if (!scene || !document.body.classList.contains('live')) return;
  const mid = innerHeight / 2;
  let best = null, bestD = Infinity;
  for (const el of shotEls) {
    const r = el.getBoundingClientRect();
    const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
    if (d < bestD) { bestD = d; best = el; }
  }
  const shot = best?.dataset.shot;
  if (shot && shot !== lastShot) {
    if (lastShot.startsWith('island') || shot.startsWith('island')) scene.swish();
    lastShot = shot;
    scene.setShot(shot);
  }
}

// ---------------- scroll reveals + counters ----------------
const revealIO = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    revealIO.unobserve(e.target);
    e.target.querySelectorAll('[data-count]').forEach(countUp);
  });
}, { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('.reveal').forEach((el, i) => { el.style.setProperty('--d', `${(i % 4) * 70}ms`); revealIO.observe(el); });
function countUp(el) {
  const to = +el.dataset.count;
  if (reduced) { el.textContent = to; return; }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 1200);
    el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------- floating nav ----------------
const nav = $('#nav');
let lastY = scrollY, tick = false;
addEventListener('scroll', () => {
  if (tick) return;
  tick = true;
  requestAnimationFrame(() => {
    const y = scrollY;
    nav.classList.toggle('is-scrolled', y > 80);
    const menuOpen = nav.contains(document.activeElement);
    nav.classList.toggle('is-hidden', y > 400 && y > lastY + 4 && !menuOpen);
    if (y < lastY - 4) nav.classList.remove('is-hidden');
    lastY = y;
    updateShot();
    tick = false;
  });
}, { passive: true });
nav.addEventListener('focusin', () => nav.classList.remove('is-hidden'));

// ---------------- boot ----------------
applyClan(state.clanId);
renderTasks();
updateAvatar();
validate();
renderCount();
if (!scene) gate.classList.add('is-ready');

// Test hook
window.__crabbSite = { scene, openPage };
