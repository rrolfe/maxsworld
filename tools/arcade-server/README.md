# Max's Arcade game server

Lets friends play the arcade games together from their own homes: who's online, waiting rooms, races, results, reactions, rematches. It's a Cloudflare Worker with one Durable Object ("main"), on the free plan. Every player connects with a WebSocket. It uses WebSocket Hibernation, so it costs nothing while nobody is sending anything.

- `src/hub.js` holds all the game logic: rooms, names, reactions, Rob's controls. It contains nothing Cloudflare-specific.
- `src/worker.js` is the Cloudflare glue: the `/ws`, `/status` and `/admin` routes and the `Arcade` Durable Object.
- `wrangler.jsonc` at the **top of the repository** is the Cloudflare config: worker name `max-arcade`, main file `tools/arcade-server/src/worker.js`, Durable Object binding `ARCADE`, and allowed page origin `https://rrolfe.github.io`. It sits at the top so Cloudflare's plain "Deploy" works with no settings.
- The arcade pages use `games/mp/mp.js` for the shared screens and `games/mp/config.js` for the server address.
- Rob's controls page is `games/mp/admin.html`.

## Setup (once, on a computer)

1. In Cloudflare, go to **Workers & Pages** → **Create application** → **From Git repository** (Import a repository). Connect GitHub and pick **rrolfe/maxsworld**.
2. Click **Deploy**. Cloudflare reads `wrangler.jsonc` at the top of the repository, so no settings are needed. It redeploys by itself every time `main` changes.
4. Open the worker → **Settings** → **Variables and Secrets** → **Add**. Type: **Secret**. Name: `ADMIN_KEY`. Value: a password you make up. Click **Deploy**.
5. Check `https://max-arcade.r-rolfe.workers.dev/status`. It shows `{"t":"pres","on":0,...}`.
6. On your phone, open `https://rrolfe.github.io/maxsworld/games/mp/admin.html` and save the key.
7. On Max's iPad, open the same page, type the key and tap **This is Max's iPad**. The key is then removed from that iPad.

## Protocol (JSON over the WebSocket)

From the browser: `hi {did, pg, tok}`, `join {g, v, n}`, `leave`, `st {d}` (progress, at most 15 a second), `fin {sc, lbl}` (lower score wins), `re {i}` (reactions 0–5), `again` (rematch), and the plain text `ping` every 25 s.

From the server: `hi {id, m, off, now}`, `pres {on, games:{golf:{p,w}, sjb:{p,w}}, off}`, `room {room:{id,g,v,st:'wait'|'go'|'done',at,round,pl:[…]}}`, `st {id, d}`, `re {id, n, i}`, `name {why}`, `closed`, `kicked`, `left`, `full`.

Games: `golf` (variants `c1`, `pro`), `sjb` (the server picks a level from 1-1 … 4-2; boss levels are left out). Up to 4 players per game. When the second player joins, a 5-second countdown starts.

## Tests

```
node test/server.mjs 8899 ../..    # local copy of the server, also serves the site
node test/hub.test.mjs             # 44 protocol checks
```

Open a page with `?mpserver=http://127.0.0.1:8899` once to point that browser at the local server (stored in localStorage `mw.mpServer`; clear it to go back).
