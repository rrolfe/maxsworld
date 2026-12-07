# Max's Arcade: playing together (plan, not built yet)

Agreed with Rob on Dec 7, 2026. Max wants friends to play against him from their own homes while he plays on his iPad. Build this in small steps and test each one with Max and a friend before adding more.

## What players see

- **Online counter** at the top of the arcade, for example "🟢 5 playing now".
- **Each game tile** shows how many people are in it and a button: "👥 2 playing · Join". If nobody is there, the button says "Start", and the tile shows "1 waiting for a partner…" until someone joins.
- **After every game:** a results card, preset reactions (👍, "GG!", "Rematch?", "Nice one!") and a **Rematch** button. There is no typed chat.
- **Nobody waits forever:** if no one joins within about a minute, the player can race a computer opponent instead.

## Who can play

- **Open to anyone.** There's no friend code for now. Rob may add one later if it gets big.
- **Players type their own name**, so Max knows who he is playing. Guardrails:
  - first name plus an optional last initial ("Liam B."), letters only, about 12 characters;
  - a rude-word filter that also catches tricks like "p00p" (the player is asked to pick another name);
  - **"Max" is reserved for Max's iPad**, so nobody can pretend to be him;
  - the name is remembered on that device.
- **Rob's controls:** an on/off switch for all multiplayer, and a way to hide or block a name, both usable from his phone.
- **Limits:** a few players per game, and a cap on how fast reactions can be sent.
- **Quiet hours:** optional, not decided yet.

## Which games, in order

Check each game's code before committing to it.

1. **Same course, take turns or play at the same time, lowest score wins (lag can't matter):** Hole-in-One Golf. **First.**
2. **Ghost races** (you see the other player, no bumping): Super Jacob Brothers (first to the flag) **first**, then Turbo Kart (first across the line) and Paper Plane (farthest flight).
3. **Same waves, highest score wins** (both players get identical enemies): Galaxy Strike, Sky Strike.
4. **Real head-to-head, later**, once the rest is solid (lag on home internet and the old iPad could feel unfair): Pixel Wrestling first, then Soccer, Football, Kickball.
5. **Single-player for now:** Sneaky Santa, Critter Quest, Sky Hero.

**Step 1 to build:** the online counter and tile counts, Hole-in-One Golf and Super Jacob Brothers racing.

## How it works behind the scenes

- The arcade stays on GitHub Pages. A small **Cloudflare game server** (Worker + Durable Objects with WebSockets, on Rob's Cloudflare account, which already runs the Card Mailbox) keeps players in sync live: who's online, per-game counts, matching players, and passing race positions and scores.
- Cloudflare builds the server straight from this repo ("Create application → From Git repository"), so Rob does no copy-and-paste. Check the free-tier limits before building.
- Keep it light for the old iPad: send small position updates a few times a second, and show the other player smoothly between updates.
- The games still work on their own if the server is down.
