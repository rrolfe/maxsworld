# Max's Arcade game server

Lets friends play the arcade games together from their own homes: who's online, waiting rooms, races, results, reactions, rematches. It's a Cloudflare Worker with one Durable Object ("main"), on the free plan. Every player connects with a WebSocket. It uses WebSocket Hibernation, so it costs nothing while nobody is sending anything.

- `src/hub.js` holds all the game logic: rooms, names, reactions, Rob's controls. It contains nothing Cloudflare-specific.
- `src/worker.js` is the Cloudflare glue: the `/ws`, `/status` and `/admin` routes and the `Arcade` Durable Object.
- `wrangler.jsonc` at the **top of the repository** is the Cloudflare config: worker name `maxsworld`, main file `tools/arcade-server/src/worker.js`, Durable Object binding `ARCADE`, and allowed page origin `https://rrolfe.github.io`. It sits at the top so Cloudflare's plain "Deploy" works with no settings.
- The arcade pages use `games/mp/mp.js` for the shared screens and `games/mp/config.js` for the server address.
- Rob's controls page is `games/mp/admin.html`.

## Setup (once, on a computer)

1. In Cloudflare, go to **Workers & Pages** → **Create application** → **From Git repository** (Import a repository). Connect GitHub and pick **rrolfe/maxsworld**.
2. Click **Deploy**. Cloudflare reads `wrangler.jsonc` at the top of the repository, so no settings are needed. It redeploys by itself every time `main` changes.
4. Open the worker → **Settings** → **Variables and Secrets** → **Add**. Type: **Secret**. Name: `ADMIN_KEY`. Value: a password you make up. Click **Deploy**.
5. Check `https://maxsworld.r-rolfe.workers.dev/status`. It shows `{"t":"pres","on":0,...}`.
6. On your phone, open `https://rrolfe.github.io/maxsworld/games/mp/admin.html` and save the key.
7. On Max's iPad, open the same page, type the key and tap **This is Max's iPad**. The key is then removed from that iPad.

## Protocol (JSON over the WebSocket)

From the browser: `hi {did, pg, tok, n}`, `join {g, v, n, room?, ch?}`, `me {n}` (set my name for the list), `ch {to}` (challenge from the waiting room), `chx` (cancel it), `cha {r, ok}` (answer a challenge), `chk` (check a challenge's time), `leave`, `st {d}` (progress, at most 15 a second), `fin {sc, lbl}` (lower score wins), `re {i}` (reactions 0–5), `again` (rematch), and the plain text `ping` every 25 s.

From the server: `hi {id, m, n, off, now}`, `pres {on, games:{golf:{p,w}, sjb:{p,w}}, off, who:[{i,n,m,pg,s}]}`, `room {room:{id,g,v,st:'wait'|'go'|'done',at,round,inv,pl:[…]}}`, `chin {r,n,m,g,v,until}` (you were challenged), `chgo {r,g,v}` (go to the game), `chend`, `chgone`, `chno {n, why}`, `chfail {n, why}`, `mename {ok, n, why}`, `st {id, d}`, `re {id, n, i}`, `name {why}`, `closed`, `kicked`, `left`, `full`.

Challenges: a player waiting alone can challenge one person who is online (anywhere on Max's World: every game page and the home page connect). The friend has 30 seconds to answer and 45 seconds to arrive after saying yes. One challenge per person at a time; after "No thanks" the same friend can't ask again for a minute. A challenge room is kept for the two of them; if the answer is no, it opens up to anyone again.

Games: `golf` (variants `c1`, `pro`), `sjb` (the server picks a level from 1-1 … 4-2; boss levels are left out), `spin` (Spin Blades; the server picks an arena: `sky`, `lava` or `ice`, and a rematch always gets a different one), `capy` (Capybara Hot Spring Race; courses `meadow`, `forest`, `snow`), `wrestle` (Pixel Wrestling, 2 players), `soccer` (Pixel Soccer, 2 players), `derby` (Pixel Kickball home run derby; stadiums `0`–`3`), `football` (Pixel Football, 2 players), score battles `galaxy`, `skystrike`, `skyhero`, `skyclassic` (missions `0`–`2`), `plane` (Paper Plane, 3 throws each), `pizza` (Pizza Rocket delivery race; planets `0`–`2`), `castle` (Castle Defense battle; lands `0`–`2`), and `hatch` (Dragon Egg Hatchery race; eggs `0`–`5`). Up to 4 players per game. When the second player joins, a 5-second countdown starts.

## Card Vault (friends' secret animals)

The same worker also runs `/vault/*` for Max's Card Vault (`src/vault.js`, Durable Object `CardVault`):

- `GET /vault/who?slug=` → `{has, lock}`: does this name have a secret animal; seconds left after wrong tries.
- `POST /vault/key {slug, name, a, set}` → `{ok, t}`: pick an animal (`set`) or tap it. 3 wrong in a row: 10 minutes' wait. Only a salted hash is kept.
- `POST /vault/upload?name&slug&up&i&n&t` → passed on to the Card Mailbox worker (service binding `MAILBOX`) when the ticket `t` is good.
- `GET /vault/status` → the mailbox's status.
- `POST /vault/edit {slug, t, remove, restore}`, `GET /vault/removed?slug=`: cards a friend took out of their binder (hidden on the page).
- `/admin` `{a:'vkeys'}` lists names with an animal, `{a:'vreset', slug}` resets one (Rob's controls page).

Tickets are signed with `ADMIN_KEY` and last 3 hours.

## Tests

```
node test/server.mjs 8899 ../..    # local copy of the server, also serves the site
node test/hub.test.mjs             # 44 protocol checks
node test/challenge.test.mjs       # challenges, with a pretend clock (no server needed)
node test/vault.test.mjs           # Card Vault secret animals (no server needed)
node test/resume.test.mjs          # dropped connections, coming back to the same game (no server needed)
```

Open a page with `?mpserver=http://127.0.0.1:8899` once to point that browser at the local server (stored in localStorage `mw.mpServer`; clear it to go back).
