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

// ---- Admin ----------------------------------------------------------------
// The password lives in a Cloudflare secret, never in the code:
//   npx wrangler secret put ADMIN_PASSWORD
// The admin page sends it as "Authorization: Bearer <password>".

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new Uint8Array(buf);
}

// Compares hashes so the check takes the same time whatever the guess.
async function isAdmin(request, env) {
  const secret = env.ADMIN_PASSWORD;
  if (!secret || secret.length < 8) return false;
  const header = request.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  const [a, b] = await Promise.all([sha256(given), sha256(secret)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function adminEntries(env) {
  const { results } = await env.DB.prepare(
    `SELECT e.id, e.handle, e.wallet, e.clan, e.tasks, e.ref_code, e.referred_by,
            r.handle AS referred_by_handle, e.invites, e.verified, e.created_at
       FROM entries e LEFT JOIN entries r ON r.ref_code = e.referred_by
      ORDER BY e.id`,
  ).all();
  return json({ entries: results });
}

async function adminVerify(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500);
  if (!ids.length) return json({ error: 'No entries given' }, 400);
  const v = body.verified ? 1 : 0;
  await env.DB.batch(ids.map((id) => env.DB.prepare('UPDATE entries SET verified = ?1 WHERE id = ?2').bind(v, id)));
  return json({ ok: true, updated: ids.length, verified: v });
}

async function adminDelete(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return json({ error: 'No entry given' }, 400);
  await env.DB.prepare('DELETE FROM entries WHERE id = ?1').bind(id).run();
  return json({ ok: true });
}

async function admin(request, env, path) {
  if (!(await isAdmin(request, env))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return json({ error: env.ADMIN_PASSWORD ? 'Wrong password.' : 'Admin password is not set on the server yet.' }, 401);
  }
  if (path === '/api/admin/login' && request.method === 'POST') return json({ ok: true });
  if (path === '/api/admin/entries' && request.method === 'GET') return adminEntries(env);
  if (path === '/api/admin/verify' && request.method === 'POST') return adminVerify(request, env);
  if (path === '/api/admin/delete' && request.method === 'POST') return adminDelete(request, env);
  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname.startsWith('/api/admin/')) return await admin(request, env, url.pathname);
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
