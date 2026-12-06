// Cloudflare Worker: serves the built site (dist/) and the waitlist API.
const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const WALLET = /^0x[0-9a-fA-F]{40}$/;
const CLANS = ['rust', 'toxic', 'frost', 'violet', 'ember', 'gold', 'ghost'];
const TASKS = ['follow', 'repost', 'reply', 'notify'];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

function refCode() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}

async function stats(env) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS total FROM entries').first();
  return json({ total: row?.total ?? 0 });
}

async function join(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Send the form again.' }, 400); }

  const handle = String(body.handle || '').trim().replace(/^@/, '');
  const wallet = String(body.wallet || '').trim();
  const clan = CLANS.includes(body.clan) ? body.clan : 'rust';
  const tasks = Array.isArray(body.tasks) ? body.tasks.filter((t) => TASKS.includes(t)) : [];
  const ref = typeof body.ref === 'string' ? body.ref.slice(0, 12) : null;

  if (!HANDLE.test(handle)) return json({ error: 'That X username doesn’t look right.' }, 400);
  if (!WALLET.test(wallet)) return json({ error: 'That wallet address doesn’t look right.' }, 400);
  if (tasks.length < TASKS.length) return json({ error: 'Finish the four tasks first.' }, 400);

  // Already on the grid: return the existing slot (same handle and wallet)
  const existing = await env.DB.prepare('SELECT id, handle, wallet, ref_code, invites FROM entries WHERE handle = ?1 OR wallet = ?2')
    .bind(handle, wallet).first();
  if (existing) {
    if (existing.handle.toLowerCase() !== handle.toLowerCase() || existing.wallet.toLowerCase() !== wallet.toLowerCase()) {
      return json({ error: 'That username or wallet is already in the nest with different details.' }, 409);
    }
    const total = (await env.DB.prepare('SELECT COUNT(*) AS t FROM entries').first()).t;
    return json({ position: existing.id, total, ref: existing.ref_code, invites: existing.invites, existing: true });
  }

  let referredBy = null;
  if (ref) {
    const inviter = await env.DB.prepare('SELECT ref_code, handle FROM entries WHERE ref_code = ?1').bind(ref).first();
    if (inviter && inviter.handle.toLowerCase() !== handle.toLowerCase()) referredBy = inviter.ref_code;
  }

  const code = refCode();
  const res = await env.DB.prepare(
    'INSERT INTO entries (handle, wallet, clan, tasks, ref_code, referred_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id',
  ).bind(handle, wallet, clan, JSON.stringify(tasks), code, referredBy).first();

  if (referredBy) {
    await env.DB.prepare('UPDATE entries SET invites = invites + 1 WHERE ref_code = ?1').bind(referredBy).run();
  }
  const total = (await env.DB.prepare('SELECT COUNT(*) AS t FROM entries').first()).t;
  return json({ position: res.id, total, ref: code, invites: 0 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname === '/api/stats' && request.method === 'GET') return await stats(env);
        if (url.pathname === '/api/join' && request.method === 'POST') return await join(request, env);
        return json({ error: 'Not found' }, 404);
      } catch (err) {
        console.error(err);
        return json({ error: 'The nest is busy. Try again in a moment.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
