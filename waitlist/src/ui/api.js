// Talks to the Cloudflare Worker at /api. When the API isn't running
// (plain `npm run dev`), it falls back to a local demo so the flow still works.
const DEMO_KEY = 'crabb_demo_nest';

function demoRead() {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || { total: 0, entries: {} }; } catch { return { total: 0, entries: {} }; }
}
function demoWrite(d) {
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch { /* storage blocked */ }
}

async function call(path, opts) {
  const res = await fetch(path, { headers: { 'content-type': 'application/json' }, ...opts });
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new Error('no-api');
  const body = await res.json();
  if (!res.ok) {
    const e = new Error(body.error || 'Something went wrong');
    e.user = true;
    throw e;
  }
  return body;
}

export async function getStats() {
  try {
    return await call('/api/stats');
  } catch (e) {
    return { total: demoRead().total, demo: true };
  }
}

export async function join(payload) {
  try {
    return await call('/api/join', { method: 'POST', body: JSON.stringify(payload) });
  } catch (e) {
    if (e.user) throw e;
    const d = demoRead();
    const key = payload.handle.toLowerCase();
    if (!d.entries[key]) {
      d.total += 1;
      d.entries[key] = { position: d.total, ref: Math.random().toString(36).slice(2, 8), invites: 0 };
      demoWrite(d);
    }
    const en = d.entries[key];
    return { position: en.position, total: d.total, ref: en.ref, invites: en.invites, demo: true };
  }
}
