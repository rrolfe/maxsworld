// Max's Card Vault: "Card Mailbox" (a Cloudflare Worker)
//
// Friends upload binder photos from the website's "Add your binder" page.
// This worker checks each photo and saves it to a PRIVATE GitHub repo
// (default: rrolfe/maxsworld-inbox). The hourly Card Robot picks them up from there.
// Nothing uploaded is public until the robot has checked it.
//
// Settings (Cloudflare → your worker → Settings → Variables and Secrets):
//   GITHUB_TOKEN   (Secret) fine-grained token with Contents: Read and write on the inbox repo only
//   INBOX_REPO     (Text, optional) default "rrolfe/maxsworld-inbox"
//   ALLOWED_ORIGINS(Text, optional) default "https://rrolfe.github.io"

const MAX_PHOTOS = 300;             // photos per upload (GitHub allows about 500 saves an hour)
const MAX_CHARS = 8 * 1024 * 1024;  // per photo, as base64 text (the page shrinks photos to well under 1 MB first)
const MAX_WAITING = 30;             // uploads waiting for the robot before the mailbox says "full"

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://rrolfe.github.io').split(',').map(s => s.trim());
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const repo = env.INBOX_REPO || 'rrolfe/maxsworld-inbox';
    if (!env.GITHUB_TOKEN) return json({ ok: false, error: 'The mailbox is not set up yet.' }, 503);

    const gh = (path, init = {}) => fetch(`https://api.github.com/repos/${repo}/${path}`, {
      ...init,
      headers: {
        'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'max-card-mailbox',
        ...(init.headers || {}),
      },
    });

    async function waitingUploads() {
      const r = await gh('contents/inbox');
      if (r.status === 404) return 0;
      if (!r.ok) throw new Error('github ' + r.status);
      const items = await r.json();
      return Array.isArray(items) ? items.filter(i => i.type === 'dir').length : 0;
    }

    try {
      // Quick health check used by the page: is the mailbox open?
      if (request.method === 'GET' && url.pathname === '/status') {
        const waiting = await waitingUploads();
        return json({ ok: true, open: waiting < MAX_WAITING, waiting });
      }

      if (request.method !== 'POST' || url.pathname !== '/upload') return json({ ok: false, error: 'Not found' }, 404);

      // ---- check the request ----
      const p = url.searchParams;
      const name = (p.get('name') || '').trim();
      const slug = p.get('slug') || '';
      const up = p.get('up') || '';
      const i = Number(p.get('i'));
      const n = Number(p.get('n'));
      if (!/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{0,23}$/.test(name)) return json({ ok: false, error: 'Please type a first name (letters only).' }, 400);
      if (!/^[a-z0-9][a-z0-9-]{0,23}$/.test(slug)) return json({ ok: false, error: 'Bad name.' }, 400);
      if (!/^\d{8}-\d{6}-[a-z0-9]{4}$/.test(up)) return json({ ok: false, error: 'Bad upload.' }, 400);
      if (!Number.isInteger(n) || n < 1 || n > MAX_PHOTOS) return json({ ok: false, error: `Up to ${MAX_PHOTOS} photos at a time, please.` }, 400);
      if (!Number.isInteger(i) || i < 0 || i >= n) return json({ ok: false, error: 'Bad photo number.' }, 400);
      // The page sends each photo as base64 JPEG text, so this worker never has to re-encode it
      // (keeps it inside Cloudflare's free CPU limit). Base64 JPEGs always start with "/9j/".
      const len = Number(request.headers.get('Content-Length') || 0);
      if (len > MAX_CHARS) return json({ ok: false, error: 'That photo is too big.' }, 413);
      const photo = (await request.text()).trim();
      if (photo.length < 1000 || photo.length > MAX_CHARS) return json({ ok: false, error: 'That photo is too big or empty.' }, 413);
      if (!photo.startsWith('/9j/') || photo.length % 4 !== 0) return json({ ok: false, error: 'That file is not a photo.' }, 415);

      const folder = `inbox/${slug}__${up}`;

      // First photo of an upload: make sure the mailbox isn't full, then leave a note for the robot.
      if (i === 0) {
        const waiting = await waitingUploads();
        if (waiting >= MAX_WAITING) return json({ ok: false, error: 'The mailbox is full right now. Please try again tomorrow!' }, 429);
        const info = { name, slug, upload: up, photos: n, at: new Date().toISOString() };
        await putFile(`${folder}/info.json`, btoa(unescape(encodeURIComponent(JSON.stringify(info, null, 2)))), `Upload from ${name}: ${n} photos`);
      }

      await putFile(`${folder}/${String(i + 1).padStart(3, '0')}.jpg`, photo, `Photo ${i + 1} of ${n} from ${name}`);
      return json({ ok: true, saved: i + 1, of: n });
    } catch (e) {
      if (e && e.message === 'busy') return json({ ok: false, busy: true, error: 'The mailbox needs a short break because lots of photos came in this hour. The photos already sent are saved. Tap "Keep sending" in a little while.' }, 429);
      return json({ ok: false, error: 'The mailbox had a hiccup. Please try again.' }, 502);
    }

    async function putFile(path, content, message) {
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = await gh(`contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content, branch: 'main' }) });
        if (r.ok) return;
        if (r.status === 422) return; // already there (a retry of the same photo)
        if (r.status === 409 && attempt < 2) { await new Promise(res => setTimeout(res, 600 * (attempt + 1))); continue; }
        if (r.status === 403 || r.status === 429) throw new Error('busy');
        throw new Error('github ' + r.status);
      }
    }
  },
};
