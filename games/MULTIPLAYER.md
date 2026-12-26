# Max's Arcade: playing together

Agreed with Rob on Dec 7, 2026. **Dec 10:** every game in the arcade except Turbo Kart (same-screen 2 players) can now be played with friends online. (Sneaky Santa and the three December games joined on Dec 26.) **Step 1 is built** (Dec 7): the online counter, Hole-in-One Golf (friends mode) and Super Jacob Brothers (race a friend). Server: `tools/arcade-server` (see its README for setup). Shared screens: `games/mp/mp.js`. Rob's controls: `games/mp/admin.html`. Max wants friends to play against him from their own homes while he plays on his iPad. Build this in small steps and test each one with Max and a friend before adding more.

## What players see

- **Online counter** at the top of the arcade, for example "🟢 5 playing now".
- **Each game tile** shows how many people are in it and a button: "👥 2 playing · Join". If nobody is there, the button says "Start", and the tile shows "1 waiting for a partner…" until someone joins.
- **After every game:** a results card, preset reactions (👍, "GG!", "Rematch?", "Nice one!") and a **Rematch** button. There is no typed chat.
- **Nobody waits forever:** if no one joins within about a minute, the player can race a computer opponent instead. *(Not built yet; for now the player can cancel and play alone.)*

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

## How step 1 plays

- **Golf:** everyone plays the same 9 holes (Course 1 or Pro) at the same time with the Starter Iron (no shop clubs, so it's fair). You see your friends' balls as see-through balls with their names. The strip at the top shows each player's hole and hits. Fewest hits wins.
- **Super Jacob Brothers:** everyone races the same level (picked at random, no boss levels). Other racers show as see-through Jacobs with their names. Shop power-ups are off in a race, falling just sends you back (no lives lost), and the secret world warps are closed. The strip shows how far along each player is and the race clock. First to the goal pole wins.
- **Spin Blades** (added Dec 10): 2–4 friends each bring the blade they built (ring, disc, tip and color from their own parts), tap LAUNCH in the green, and battle in one arena. The first player in the room runs the battle and sends everyone the blade positions; the others send their steering and boosts. If that player leaves, the next one takes over. Two friends never share a color. Last blade spinning wins; places are 1st to 4th, and everyone earns coins (30 for the winner, 10 for the rest).
- **Capybara Hot Spring Race** (added Dec 10): 2–4 friends race the same course (Meadow Run, Forest Creek or Snowy Hot Spring) at the same time. Friends show as see-through capybaras wearing their own hats and colors, and the bar at the top shows where everyone is. Each player has their own snacks. Fastest time to the hot spring wins; the card shows each time and snack count.
- **Pizza Rocket** (added Dec 10): a pizza delivery race for 2–4 friends. Everyone gets the same planet (Moon Base, Mars Diner or Ringo Rings), the same 3 alien orders and the same space rocks. Make each pizza, fly it to the alien, and get tips. Most tips after 3 deliveries wins; the card shows each total and how many pizzas were perfect. Tips go into each player's own coins.
- **Castle Defense** (added Dec 10): a castle battle for 2–4 friends. Everyone defends the same land (Green Meadow, Snowy Pass or Lava Valley) against the same 10 waves on their own screen. Waves start by themselves after a short countdown, and there is no pausing. Most waves stopped wins; if that's a tie, most hearts left wins. Gems go into each player's own castle.
- **Dragon Egg Hatchery** (added Dec 10): a hatch race for 2–4 friends. Everyone gets the same kind of egg (Fire, Water, Leaf, Cloud, Crystal or Star) and keeps it warm, turns it and sings to it. First to hatch wins; the card shows each time and which dragon came out. Everyone keeps the dragon they hatched.
- **Pixel Wrestling** (added Dec 10): a 1 vs 1 match against a friend. Each player brings the wrestler they picked (the same pick gets a red-and-black look for the second player). The first player in the room runs the match; the friend's device sends its button taps (as running counts, so fast tapping to kick out of a pin still counts) and draws the match from the host's updates, about 13 a second. A friend who leaves loses the match. Code: `games/pixel-wrestling/net.js`.
- **Pixel Soccer** (added Dec 10): team against team, two 2-minute halves; a tie goes to a penalty shootout. Each player picks their team (the same team gets a second kit). The first player in the room runs the match with the left team; the friend controls the right team: their joystick and buttons go to the host (buttons are numbered so none get lost), and their screen draws all 22 players from the host's updates. The friend charges shots on their own screen and sends the power when they let go. Code: `games/pixel-soccer/net.js`.
- **Pixel Kickball** (added Dec 10): a Home Run Derby against 1–3 friends. Everyone kicks in the same stadium at the same time (10 outs each), the strip at the top shows everyone's home runs as they go, and most home runs wins (a tie goes to the longest kick). Rematch picks a new stadium. Code: `games/pixel-kickball/net.js`.
- **Pixel Football** (added Dec 10): team against team, four 1-minute quarters (overtime if tied). Each player picks their own plays from their own screen (offense picks a play, defense picks a call), the offense hikes, and each side runs, throws, jukes and tackles for their own team. Same setup as Soccer: the first player runs the game, the friend's device sends its joystick and numbered button presses and draws the game from the host's updates; throws are charged on the friend's screen. Code: `games/pixel-football/net.js`.
- **Flying games: score battles** (added Dec 10): Galaxy Strike, Sky Strike, Sky Hero and Sky Hero Classic. 2–4 friends fly the same mission (one of the first three) at the same time; the strip at the bottom shows everyone's score live; when everyone has finished or been shot down, the best score wins. Shared helper: `games/mp/battle.js` (wraps each game's `levelDone()` and `gameOver()`).
- **Paper Plane contest** (added Dec 10): everyone gets 3 throws at the same time; the longest throw wins. Code: `games/paper-plane/net.js`.
- **Bullseye Quest contest** (added Dec 21): 2–4 friends each get 10 shots at the same still target at the same time, all with the same Crossbow and Steel bolts (since Dec 26, so it's fair). The strip at the top shows everyone's points and shots left; most points wins. Coins and prizes go to each player. Code: inside `games/bullseye-quest/index.html` (`netSetup`).
- **Ping Pong Houses** (added Dec 26): 1 vs 1, first to 5, in a random place (the ball floats on the Moon). No host: each device plays its own ball and sends only serves, hits and misses, so each player decides if they hit the ball and lag can't steal a point. The ball flying away is slowed a little to hide the delay. If a friend's device goes quiet for 7 seconds, the point starts over; if they leave, they lose. Both players get paid in their own game. Also has 2 players on one screen. Code: `netStart` and `netGet` in `games/ping-pong-houses/index.html`.
- **Timed battles** (added Dec 26): Snowball Fort Fight (most kids splatted), Squirt Gun Showdown (most kids soaked, a boss tank counts as 5) and North Pole Helper (most presents made, same orders for everyone). 2–4 friends, 90 seconds, and the clock ends at the same moment for everyone. Everyone gets the same gear, so it's fair. If you get snowed or soaked you're back in 4 seconds. Players' own saved games are put away during a battle and come back after it, plus 3 coins for each point. Shared helper: `games/mp/timed.js`.
- **Sneaky Santa race** (added Dec 26): 2–4 friends sneak into the same house (one of the first three) at the same time with the same hearts and items. 100 points for each present; if you get out, 1 point for every second left and 50 if nobody saw you. Best score wins. No pausing: tapping pause twice leaves the race. Code: at the end of `games/sneaky-santa/index.html`.
- **Playing alone is always one tap away** (added Dec 26): every friends window has a 🎮 Play by myself button, which also takes `?mp=1` out of the address so the window doesn't come back on reload. Snowball and Squirt pause the solo game while a friends window is open (`MP.open()`).
- After every game: results, reactions and Rematch (a new random level for Super Jacob, a new arena for Spin Blades, a new course for the Capybara race).
- **Friend cam** (added Dec 7): a small window in the corner shows a friend's game live: in Golf their hole, ball and aim line; in Super Jacob the level around them as they run (enemies left out, because each player has their own). ⇄ switches between friends, – shrinks the window. **😀 Send a reaction** under it sends emojis during play.
- **Challenges** (added Dec 7): friends don't have to press Play at the same moment. The arcade shows who's here ("Here now: Liam B. and 1 more") with **⚔️ Challenge a friend**, and the waiting room lists everyone online with a ⚔️ Challenge button. The friend gets a popup wherever they are on Max's World (any game or the home page): "Max challenged you! Golf · Pro Course" with **▶ Play!** / **No thanks** and 30 seconds to answer. Play takes them straight into the game with the challenger. Players with no name show as "Someone" and can add a name from the list.
- **Dropped connections** (fixed Dec 8): an iPad that falls asleep or loses Wi-Fi used to sit on a frozen screen, and the server dropped it from the game. Now pages check the connection every 10 seconds and when they wake up, reconnect by themselves and go straight back into the same game (even after the page reloads). The others see "📡 reconnecting…"; after 45 seconds without them, the game goes on without them. Someone on a results screen shows as "just finished a game" and can be challenged.

## Which games, in order

Check each game's code before committing to it.

1. **Same course, take turns or play at the same time, lowest score wins (lag can't matter):** Hole-in-One Golf. **First.**
2. **Ghost races** (you see the other player, no bumping): Super Jacob Brothers (first to the flag) **first**, then Turbo Kart (first across the line) and Paper Plane (farthest flight).
3. **Same waves, highest score wins** (both players get identical enemies): Galaxy Strike, Sky Strike.
4. **Real head-to-head, later**, once the rest is solid (lag on home internet and the old iPad could feel unfair): Pixel Wrestling first, then Soccer, Football, Kickball.
5. **Single-player for now:** none.

**Step 1 to build:** the online counter and tile counts, Hole-in-One Golf and Super Jacob Brothers racing.

## How it works behind the scenes

- The arcade stays on GitHub Pages. A small **Cloudflare game server** (Worker + Durable Objects with WebSockets, on Rob's Cloudflare account, which already runs the Card Mailbox) keeps players in sync live: who's online, per-game counts, matching players, and passing race positions and scores.
- Cloudflare builds the server straight from this repo ("Create application → From Git repository"), so Rob does no copy-and-paste. Check the free-tier limits before building.
- Keep it light for the old iPad: send small position updates a few times a second, and show the other player smoothly between updates.
- The games still work on their own if the server is down.
