// Max's Card Vault: secret-animal passwords for friends' binders, and cards friends take out of their binder.
// Plain logic, no Cloudflare-specific code: the Cloudflare Durable Object (worker.js) and the local test
// server (test/server.mjs) both use it.
//
// A friend picks one of 20 animals as the password for their binder. Only a salted hash is kept.
// The right animal gets a "ticket" (good for 3 hours) that lets them send photos or change their binder.
// 3 wrong animals in a row: that name waits 10 minutes. Rob can reset a forgotten animal from the admin page.

export const ANIMALS = ['dog', 'cat', 'bunny', 'fox', 'bear', 'panda', 'koala', 'tiger', 'lion', 'pig',
  'frog', 'monkey', 'penguin', 'owl', 'unicorn', 'turtle', 'octopus', 'shark', 'dino', 'capybara'];
export const TRIES = 3;
export const LOCK_MS = 10 * 60 * 1000;
export const TICKET_MS = 3 * 3600 * 1000;
export const SLUG = /^[a-z0-9][a-z0-9-]{0,23}$/;
const CARD_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const NAME = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{0,23}$/;

const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
async function hmac(key, s) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(s)));
}
function salt() { const a = new Uint8Array(12); crypto.getRandomValues(a); return hex(a); }

export async function makeTicket(secret, slug, now) {
  const exp = now + TICKET_MS;
  return slug + '.' + exp + '.' + (await hmac(secret, 'vault|' + slug + '|' + exp)).slice(0, 32);
}
export async function checkTicket(secret, t, slug, now) {
  const m = String(t || '').match(/^([a-z0-9-]{1,24})\.(\d{10,16})\.([0-9a-f]{32})$/);
  if (!secret || !m || m[1] !== slug || Number(m[2]) < now) return false;
  return (await hmac(secret, 'vault|' + slug + '|' + m[2])).slice(0, 32) === m[3];
}

export class Vault {
  // st = { get(k), put(k, v), delete(k), list(prefix) -> Map }; secret = ADMIN_KEY; now() = ms
  constructor(st, secret, now) { this.st = st; this.secret = secret; this.now = now || (() => Date.now()); }

  async lockLeft(slug) {
    const f = await this.st.get('f:' + slug);
    return f && f.until > this.now() ? Math.ceil((f.until - this.now()) / 1000) : 0;
  }

  // GET /vault/who?slug=  does this name have an animal yet? is it waiting after wrong tries?
  async who(slug) {
    if (!SLUG.test(slug || '')) return { ok: false, error: 'Bad name.' };
    return { ok: true, has: !!(await this.st.get('k:' + slug)), lock: await this.lockLeft(slug) };
  }

  // POST /vault/key {slug, name, a, set}
  async key(b) {
    const slug = String(b.slug || ''), a = String(b.a || '');
    if (!SLUG.test(slug)) return { ok: false, error: 'Bad name.' };
    if (ANIMALS.indexOf(a) < 0) return { ok: false, error: 'Pick an animal.' };
    if (!this.secret) return { ok: false, error: 'The vault is not set up yet.' };
    const k = await this.st.get('k:' + slug);
    if (b.set) {
      if (k) return { ok: false, why: 'taken', error: 'This name already has a secret animal. Tap yours!' };
      const name = String(b.name || '').trim();
      if (!NAME.test(name)) return { ok: false, error: 'Please type a first name (letters only).' };
      const s = salt();
      await this.st.put('k:' + slug, { s, h: await sha(s + ':' + a), name, at: new Date(this.now()).toISOString() });
      await this.st.delete('f:' + slug);
      return { ok: true, t: await makeTicket(this.secret, slug, this.now()) };
    }
    if (!k) return { ok: false, why: 'none', error: 'This name doesn’t have a secret animal yet.' };
    const lock = await this.lockLeft(slug);
    if (lock) return { ok: false, why: 'locked', wait: lock, error: 'Too many tries. Wait a few minutes.' };
    if ((await sha(k.s + ':' + a)) === k.h) {
      await this.st.delete('f:' + slug);
      return { ok: true, t: await makeTicket(this.secret, slug, this.now()) };
    }
    const f = (await this.st.get('f:' + slug)) || { n: 0, until: 0 };
    f.n = (f.until && f.until <= this.now() ? 0 : f.n) + 1;
    f.until = 0;
    if (f.n >= TRIES) { f.n = 0; f.until = this.now() + LOCK_MS; }
    await this.st.put('f:' + slug, f);
    if (f.until) return { ok: false, why: 'locked', wait: Math.ceil(LOCK_MS / 1000), error: 'Too many tries. Wait 10 minutes.' };
    return { ok: false, why: 'wrong', left: TRIES - f.n, error: 'That’s not the right animal.' };
  }

  // GET /vault/removed?slug=  the cards a friend took out (or, with no slug, how many per friend)
  async removed(slug) {
    if (slug) {
      if (!SLUG.test(slug)) return { ok: false, error: 'Bad name.' };
      return { ok: true, ids: (await this.st.get('r:' + slug)) || [] };
    }
    const all = {};
    for (const [k, v] of await this.st.list('r:')) if (v && v.length) all[k.slice(2)] = v.length;
    return { ok: true, all };
  }

  // POST /vault/edit {t, slug, remove:[ids], restore:[ids]}
  async edit(b) {
    const slug = String(b.slug || '');
    if (!(await checkTicket(this.secret, b.t, slug, this.now()))) return { ok: false, why: 'ticket', error: 'Tap your secret animal again.' };
    const ids = new Set((await this.st.get('r:' + slug)) || []);
    const rm = Array.isArray(b.remove) ? b.remove : [], back = Array.isArray(b.restore) ? b.restore : [];
    if (rm.length + back.length > 2000) return { ok: false, error: 'Too many cards at once.' };
    for (const id of rm) if (CARD_ID.test(String(id))) ids.add(String(id));
    for (const id of back) ids.delete(String(id));
    if (ids.size > 3000) return { ok: false, error: 'Too many cards.' };
    if (ids.size) await this.st.put('r:' + slug, Array.from(ids)); else await this.st.delete('r:' + slug);
    return { ok: true, ids: Array.from(ids) };
  }

  // Rob's controls (the caller checks the admin key): list names with an animal, reset one
  async admin(b) {
    if (b.a === 'vreset') {
      const slug = String(b.slug || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (!SLUG.test(slug)) return { ok: false, error: 'Type the name, like Liam B.' };
      const had = !!(await this.st.get('k:' + slug));
      await this.st.delete('k:' + slug); await this.st.delete('f:' + slug);
      return { ok: true, reset: had ? slug : '', error: had ? '' : 'That name has no secret animal.' };
    }
    const list = [];
    for (const [k, v] of await this.st.list('k:')) {
      const slug = k.slice(2);
      list.push({ slug, name: v.name || slug, at: v.at || '', lock: await this.lockLeft(slug) });
    }
    list.sort((x, y) => x.name.localeCompare(y.name));
    return { ok: true, keys: list };
  }
}

// One HTTP handler for the vault, used by the Cloudflare worker and the test server.
// mailbox(path, init) forwards to the Card Mailbox; returns a Response.
export async function vaultHttp(request, vault, secret, mailbox, json) {
  const url = new URL(request.url);
  const p = url.pathname;
  const body = async () => { try { return await request.json(); } catch (e) { return {}; } };
  if (p === '/vault/who') return json(await vault.who(url.searchParams.get('slug')));
  if (p === '/vault/removed') return json(await vault.removed(url.searchParams.get('slug') || ''));
  if (p === '/vault/key' && request.method === 'POST') return json(await vault.key(await body()));
  if (p === '/vault/edit' && request.method === 'POST') return json(await vault.edit(await body()));
  if (p === '/vault/status') {
    if (!mailbox) return json({ ok: false, error: 'The mailbox is not connected.' }, 503);
    return mailbox('/status', { method: 'GET' });
  }
  if (p === '/vault/upload' && request.method === 'POST') {
    const q = url.searchParams, slug = q.get('slug') || '';
    if (!(await checkTicket(secret, q.get('t'), slug, Date.now()))) return json({ ok: false, why: 'ticket', error: 'Tap your secret animal again, then keep sending.' }, 401);
    if (!mailbox) return json({ ok: false, error: 'The mailbox is not connected.' }, 503);
    q.delete('t');
    const photo = await request.text();
    return mailbox('/upload?' + q.toString(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: photo });
  }
  return json({ ok: false, error: 'Not found' }, 404);
}
