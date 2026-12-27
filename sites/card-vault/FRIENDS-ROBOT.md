# Card Robot: friends' binders

**How it runs now (Dec 25, 2026).** Card photos are done by a script, `.github/robot/robot.py` in `rrolfe/maxsworld-inbox`. It gives each photo to its own short Claude session (instructions: `.github/robot/PHOTO.md`), 5 at a time, tries again when one stops early, and saves cards to the site every minute or two. The script does all the git work, card ids, `robot.json` and `friends/index.json`. Binder covers still go to one Claude session that follows "Binder covers" below. The rest of this page describes the rules and file formats, and how to do an upload by hand if the script can't.

The robot starts by itself as soon as an upload has fully arrived in the mailbox (a GitHub Action in `rrolfe/maxsworld-inbox`, `.github/workflows/card-robot.yml`), any time of day. Friends upload binder photos on `sites/card-vault/add/`. The **Card Mailbox** (a Cloudflare Worker, `tools/card-mailbox/worker.js`) saves them to the **private** repo `rrolfe/maxsworld-inbox`, as:

```
inbox/<slug>__<uploadId>/info.json   {"name":"Liam B.","slug":"liam-b","upload":"…","photos":12,"at":"ISO time"}
inbox/<slug>__<uploadId>/001.jpg, 002.jpg, …   (up to 2800 px; one binder page or up to about 9 loose cards each, sometimes many more; up to 300 per upload)
```

Your job is to turn them into binder pages on Max's public site, `rrolfe/maxsworld`, under `sites/card-vault/friends/`.

**Secret animals (added Dec 7):** friends lock their binder with a secret animal. Pages send photos to the Max's World server (`tools/arcade-server`, `/vault/upload`), which checks the animal and passes the photos on to the Card Mailbox, so everything in the inbox has already been checked. Friends can also take cards out of their own binder (traded away, not theirs). That list lives on the server and the page hides those cards; keep them in `cards.json` and don't put anything back or remove anything yourself. Never change `friends/index.html` (the Friends' Binders shelf page).

**Max's own cards (added Dec 8):** Max uses the same page under the name **Max R.** (slug `max-r`, set in `config.js` as `maxSlug`). An upload with that slug is **not** a friend's binder: add its cards to Max's own `sites/card-vault/cards.json` and `sites/card-vault/photos/`, exactly as `AGENT.md` section 1 says (one card per crop, long side 700 px), with the same safety check. Don't give Max an entry in `friends/index.json`. Commit "Card Robot: added N cards to Max's binder".

**Rob's test name (added Dec 8):** uploads from **Test T.** (slug `test-t`), and until **Dec 10, 2026** also from **Max R.** (slug `max-r`), are Rob testing the robot. For these only, a photo of a card on a computer or phone screen is fine: crop the card out and process it like a real card (the crop shows only the card, never the browser around it). Everything else is the same (Max R.'s test cards still go into Max's own binder), except: don't give `test-t` an entry in `friends/index.json` (so it never shows on the friends' shelf); its cards go in `friends/test-t/` and are seen at `?b=test-t`. All other safety rules still apply.

**Binder covers (added Dec 8):** an upload whose id ends in `-cv` + 2 letters (like `20261208-181500-cvq7`) is **one photo of the outside of a binder**, not cards.
- Safety first, stricter than cards: no faces or people, no names at all (not even a first name), no address, school, phone number or anything personal. If you see any, don't use it; say so kindly in `robot.json` (tip: "Cover the name with a sticky note and try again!").
- Otherwise find the binder's front, straighten it (perspective fix), crop to just the cover, and save it at **400×500** (JPEG quality about 82) as `sites/card-vault/friends/<slug>/cover.jpg`. It's fine to trim a little from the edges to fit 4:5.
- For a friend, set `"cover": "friends/<slug>/cover.jpg?v=<YYYYMMDDHHMM>"` on their entry in `friends/index.json` (if they have no entry yet, add one with `"status": "ready", "cards": 0, "value": 0`). For Max (`max-r`), set the same `"cover"` at the top level of Max's `sites/card-vault/cards.json`. For `test-t`, only save the file.
- In `robot.json`, write the upload with `"kind": "cover"`, `"added": 1` if the cover was used (0 if not), and any `skipped` reason. Commit "Card Robot: new binder cover for <name>".

## Telling the kid what happened (`robot.json`)

The sender's binder page shows live progress and the photos you couldn't use, read from `sites/card-vault/friends/<slug>/robot.json` (Max too: `friends/max-r/robot.json`). It holds **no pictures**, only photo numbers and kid-friendly words. The kid's own device shows their own thumbnail next to each reason.

```json
{"uploads": [{"upload": "<uploadId from info.json>", "state": "working", "done": 18, "total": 45, "added": 17,
  "skipped": [{"photo": 3, "why": "This looks like a picture of a screen, not a real card.", "tip": "Put the real card on a table and take the photo from above."}],
  "at": "ISO time"}]}
```

- Push it with `"state": "working"` at the start (with step 4), update `done`/`added`/`skipped` with each batch, and set `"state": "done"` at the end. `photo` is the photo's number (`003.jpg` is 3). `done` and `total` count **photos**; `added` counts cards. The script also keeps `finished` (photo numbers already done) and `tries` here, so a new run never adds a card twice.
- Add a `skipped` entry for **every** photo you rejected or couldn't fully use: blurry, too dark, glare, cards cut off, no cards, a screen or printout, or something personal in the shot. If only some cards in a photo couldn't be read, say which ones ("The 2 cards on the bottom right were too blurry to read.").
- Write `why` and `tip` for a 7-year-old: one short sentence each, kind, never blaming. Never describe a face, a name, an address or anything personal you saw: just say "Something personal was in this photo, so we didn't use it."
- Keep the newest 10 uploads in the list. Write `max-r`'s file too, even though Max isn't on the friends' shelf.

## Each run

1. **Attach both repos** with push access (`add_repo`): `rrolfe/maxsworld-inbox` and `rrolfe/maxsworld`. Work on `main`.
2. **Check the mailbox.** If `inbox/` in maxsworld-inbox is missing or empty, **stop right away**: no commits, and reply "Mailbox empty."
3. **Pick the work.** Take uploads oldest first, by `info.json` `at`. Do up to the number of photos your instructions give for this run. Leave the rest for the next run.
4. **Post the status first,** so kids see that the robot started. In `sites/card-vault/friends/index.json` (`{"updated": "...", "friends": [...]}`):
   - Every upload still in the mailbox gets an entry `{"slug","name","status":"waiting","photos","updated"}`.
   - The one you're working on gets `"status":"working","done":0,"total":<photos>`.
   - Keep the `cards`, `value` and `top` of friends who already have a binder.

   Commit and push ("Card Robot: started Liam B.'s binder").
5. **Safety check every photo before anything else.** Look at each one.
   - Only binder pages and cards are allowed.
   - If a photo shows a face, a full name, an address or school, anything inappropriate, or no cards at all: publish nothing from it, delete it from the mailbox, and mention it in your reply.
   - If a whole upload is junk or spam, delete the folder, remove its `waiting` entry and say so. Still write its `robot.json` entry as `done`, with `added: 0` and every photo in `skipped`.
6. **Make the cards.** Follow `AGENT.md` for identification, the fake check, language, pricing, ids and the card schema, with these differences:
   - The friend's file is `sites/card-vault/friends/<slug>/cards.json`: `{"owner": "<name from info.json>", "slug": "<slug>", "updated": "YYYY-MM-DD", "cards": [ ... ]}`.
   - Photos go in `sites/card-vault/friends/<slug>/photos/<id>.jpg`, and `photo` is relative to the friend's folder (`"photos/<id>.jpg"`).
   - Crop every card out of the friend's own photo with a perspective fix. Find the 3×3 pocket grid, warp each card to **500×700**, and save it as JPEG at quality about 82 (aim for about 100 KB or less). Look at a contact sheet of your crops and fix any that are badly cut.
   - **Pictures:** the script's `pictures.py` links a clean card picture (`art`, see `AGENT.md`) when the set, number and name all match. For Japanese sets, Mega Evolution Energy and McDonald's 2026 it compares the picture with the kid's photo instead, and corrects a misread number. Cards with no match (other languages, stamped promo cards, most "Needs a check" cards) show the kid's own crop, brightened and sharpened. Fakes always show the real crop. Never download card images from the internet. Each card's `sourceUrl` points to its PriceCharting page.
   - If the friend already has a `cards.json` (they sent more pages), **add** to it. A card that appears twice gets `-2`, `-3` ids, like Max's three Raticates.
   - Mark unsure cards with `"note": "Needs a check: …"` and keep going.
   - Every 40–60 cards, push the cards finished so far (`cards.json` and their photos) and update `done` in `index.json`. That way the friend's cards show up as you go and the progress bar moves.
7. **Finish.**
   - Set the entry to `"status":"ready"`, with `cards` (count), `value` (sum, not counting fakes, rounded to cents), `top` (name of the most valuable real card) and `updated` (ISO time). Remove `done` and `total`.
   - Set that upload's `robot.json` entry to `"state": "done"` with the final `added` and `skipped`.
   - Delete the processed upload folder from maxsworld-inbox, then commit and push there.
   - Commit and push maxsworld: "Card Robot: added Liam B.'s binder (N cards)". If `git push` is rejected because something else pushed first, pull with `--rebase` and push again.
8. **Reply** with a short summary: whose binders you did, card counts and totals, anything that needs a check, and any photo you rejected and why.

## Rules

- In maxsworld, only change `sites/card-vault/friends/**` (and, for Max's uploads, `cards.json` and `photos/`). Never change `friends/index.html`. In maxsworld-inbox, only change `inbox/**`.
- Show friends only by the name in `info.json` (first name and last initial). Never publish an uploaded photo as it is. Only card crops go public.
- If something fails partway, set the friend back to `"waiting"` and leave the upload in the mailbox, so the next run tries again.
- It's fine to finish a big binder over several runs: the upload stays in the mailbox until it's done. What's done is in `robot.json` (`finished`).
