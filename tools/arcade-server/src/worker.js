// Max's Arcade game server (Cloudflare Worker + one Durable Object).
// All players connect to the same Durable Object "main" with a WebSocket. It uses Cloudflare's
// WebSocket Hibernation, so it costs nothing while nobody is sending anything.
//
//   GET  /ws      WebSocket for the arcade and the games
//   GET  /status  who's online (JSON), for a quick check
//   POST /admin   Rob's controls, needs the ADMIN_KEY secret: {"key":"…","a":"state|off|on|block|unblock|maxtok","name":"…"}
import { Hub } from './hub.js';

const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://rrolfe.github.io').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.indexOf(origin) >= 0 ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const stub = env.ARCADE.get(env.ARCADE.idFromName('main'));
    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (origin && allowed.indexOf(origin) < 0) return new Response('Forbidden', { status: 403 });
      return stub.fetch(request);
    }
    if (url.pathname === '/status' || url.pathname === '/admin') {
      const r = await stub.fetch(request);
      const out = new Response(r.body, r);
      for (const k in cors) out.headers.set(k, cors[k]);
      out.headers.set('Cache-Control', 'no-store');
      return out;
    }
    return new Response("Max's Arcade game server is running.", { headers: cors });
  },
};

async function maxToken(env) {
  if (!env.ADMIN_KEY) return null;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ADMIN_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('max-ipad'));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

function wrap(ws) {
  return {
    ws,
    get att() { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } },
    setAtt(a) { try { ws.serializeAttachment(a); } catch (e) { /* socket already closed */ } },
    send(t) { try { ws.send(t); } catch (e) { /* closed */ } },
    close(code, reason) { try { ws.close(code, reason); } catch (e) { /* closed */ } },
  };
}

export class Arcade {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    // the browsers send "ping" every 25 seconds; Cloudflare answers without waking the object up
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.hub = new Hub({
      sockets: () => ctx.getWebSockets().map(wrap),
      load: async () => (await ctx.storage.get('data')) || null,
      save: d => ctx.storage.put('data', d),
      now: () => Date.now(),
      maxToken: () => maxToken(env),
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    await this.hub.ready();
    if (url.pathname === '/ws') {
      const pair = new WebSocketPair();
      const client = pair[0], server = pair[1];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({});
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname === '/status') return json(this.hub.presence());
    if (url.pathname === '/admin' && request.method === 'POST') {
      let body = null;
      try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'Bad request' }, 400); }
      if (!this.env.ADMIN_KEY) return json({ ok: false, error: 'The ADMIN_KEY secret is not set up yet.' }, 503);
      if (!body || body.key !== this.env.ADMIN_KEY) return json({ ok: false, error: 'Wrong key' }, 403);
      return json(await this.hub.admin(body));
    }
    return json({ ok: false }, 404);
  }

  async webSocketMessage(ws, msg) {
    await this.hub.ready();
    await this.hub.message(wrap(ws), typeof msg === 'string' ? msg : '');
  }

  async webSocketClose(ws, code, reason, wasClean) {
    await this.hub.ready();
    await this.hub.close(wrap(ws));
    try { ws.close(1000, 'bye'); } catch (e) { /* already closed */ }
  }

  async webSocketError(ws) {
    await this.hub.ready();
    await this.hub.close(wrap(ws));
  }
}
