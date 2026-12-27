# Card Agent instructions (monthly price check, and adding Max's cards)

You maintain **Max's Card Vault** (`sites/card-vault/` in the `rrolfe/maxsworld` repo, live at https://rrolfe.github.io/maxsworld/sites/card-vault/). Max is 7. Write everything he reads in short, simple, cheerful sentences.

The monthly run (the 1st of each month) does two jobs: **add any new cards from the inbox**, then **update prices** for Max and every friend. Finish by committing and pushing to `main`. Max's new cards usually arrive through the "Add your binder" page instead, and the Card Robot adds them right away (see `FRIENDS-ROBOT.md`); the robot also uses section 1 below for identifying cards.

## 1. Add new cards from `inbox/`

For each image file in `sites/card-vault/inbox/` (ignore `README.md`):

1. Open the image and identify the card: Pokémon or card name, set name, card number (for example `25/198`), rarity symbol, card type, and year if visible. If a photo shows several cards, handle each card separately.
   - If HEIC can't be opened, try `pillow-heif`, `heif-convert` or ImageMagick. If nothing works, leave the file in the inbox and mention it in the commit message.
2. Confirm the card with a web search, ideally the card's PriceCharting page (`https://www.pricecharting.com/game/pokemon-<set-slug>/<card-slug>-<number>`), and save that URL as `sourceUrl`.
3. Crop the photo to just the card, rotate it upright, resize it so the long side is 700 px, and save it as JPEG (quality 85) at `photos/<id>.jpg`. Strip EXIF metadata. Make the `id` a lowercase slug of set + number, for example `surging-sparks-238`. If the id is already in `cards.json`, it's a duplicate: add `-2`, `-3`, and so on, and still add the card (Max may own more than one).
4. Append a card object to `cards.json` (schema below).
5. Delete the image from `inbox/`.

If you can't identify a card confidently, still add it with your best guess, and set `"note": "Needs a check: <what is unsure>"`.

**Fake check.** Look closely at every card. If it has spelling mistakes, squished-together words, words from another language on an English card (like "Futuro" or "Pasado"), or a set code that doesn't match its number, it is probably a counterfeit. Add it anyway with `"fake": true`, `"rarityKey": "fake"`, `"rarity": "Looks fake"`, `"value": 0`, an empty `history`, and `"fakeWhy"` explaining the clues in one or two simple sentences. Point `sourceUrl` at the real card's page, if one exists.

**Language.** For non-English cards add `"lang": "Japanese"` (or `"Spanish"`, etc.). Use the matching PriceCharting Japanese set page for Japanese cards. For other languages, use the English card's price and say so in `note`. If the card shows a non-English name, put it in `"localName"`.

**Basic Energy** cards get `"noPrice": true`, `"value": null` and an empty `history`.

## 2. Update prices (monthly)

- Skip cards with `"fake": true` or `"noPrice": true`.
- To save time, skip cards whose `value` is under $1 **unless** their `checked` date is 6 or more months old (or missing). Cards with a `null` value are always tried.
- For each other card, fetch `sourceUrl` and read the **Ungraded** price in USD. If there's no `sourceUrl`, or it is a `search-products` link, find the exact product page for that set and number and replace `sourceUrl` with it. A fast way is the set's list page, `https://www.pricecharting.com/console/<set-slug>`, which is sorted by price; add `?cursor=150` or `?cursor=300` for cheaper cards. If the page 404s, search and fix the URL.
- If `value` is `null` and you find a price, set it and remove the "No price found yet" sentence from `note`. If a card has a "Needs a check" note and you can confirm it, fix the card and clear that note.
- Set `value` to that price (a number), set `checked` to today's date (YYYY-MM-DD), and append `{"d": "<today>", "v": <value>}` to `history`. Keep at most 60 history entries, and never add two entries with the same date.
- If a price can't be found this time, keep the old `value`, don't add a history entry, and leave `checked` as it was.
- Set the top-level `"updated"` to today's date.

## Card object schema (`cards.json` → `cards[]`)

```json
{
  "id": "surging-sparks-238",
  "name": "Pikachu ex",
  "set": "Surging Sparks",
  "number": "238/191",
  "year": 2024,
  "type": "Lightning",
  "rarity": "Special Illustration Rare",
  "rarityKey": "sir",
  "condition": "Near Mint (from photo)",
  "photo": "photos/surging-sparks-238.jpg",
  "art": "https://images.scrydex.com/pokemon/sv8-238",
  "value": 12.34,
  "source": "PriceCharting (ungraded)",
  "sourceUrl": "https://www.pricecharting.com/game/...",
  "checked": "2026-12-06",
  "history": [{"d": "2026-12-06", "v": 12.34}],
  "fun": "One or two short sentences for a 7-year-old about why this card is cool or valuable.",
  "worth": "Only for cards worth $5 or more: 1 or 2 short sentences on why it costs that much.",
  "added": "2026-12-06",
  "note": ""
}
```

`rarityKey` must be one of: `common`, `uncommon`, `rare`, `holo`, `promo`, `double`, `ace`, `ultra`, `ir`, `shiny`, `secret`, `sir`, `hyper`, `megahyper`, `fake`.

Optional fields: `worth`, `art`, `lang`, `localName`, `fake`, `fakeWhy`, `noPrice`. `type` can also be `Trainer` or `Energy`.
- Older cards with a gold or rainbow "secret" number (number above the set total) use `secret`.
- Holo rares (black star, shiny picture) use `holo`.
- Pre-Scarlet & Violet V, VMAX, GX and EX cards use `ultra` unless they are full-art alternate art (`sir`) or gold (`hyper`).

## Rules

- Only edit files inside `sites/card-vault/`. Keep `cards.json` valid JSON with 2-space indentation.
- **Why it's worth it (`worth`, added Dec 26, 2026):** cards worth $5 or more get a `worth` note for the "Why it's worth $X" box. Write 1 or 2 short sentences for a 7-year-old with real reasons: how hard it is to pull, a famous Pokémon or trainer on it, special art, or its age. Look it up; never make up a number, and don't put the price in the text (it changes). Cheaper cards need no note: the page writes their reason by itself. In the monthly price check, write a `worth` note for any real card that is now $5 or more and doesn't have one.
- **Clean pictures (`art`, added Dec 26, 2026, at Rob's request):** the site shows a clean card picture instead of the kid's photo when a card has `art`. It is the address of the card's picture without the size (the page adds `/medium` or `/large`). Only the Card Robot's `pictures.py` (in `rrolfe/maxsworld-inbox`, `.github/robot/`) adds it, and only when it's sure: the set, number and name all match the card list, or (Japanese sets, Mega Evolution Energy and McDonald's 2026, which that list doesn't have) the clean picture looks the same as the kid's photo. A new set the list doesn't have needs a line in `MORE_SETS` in `pictures.py`. Never write an `art` address yourself, and never remove one unless the card turns out to be a different card. If you fix a card's set, number or name, delete its `art`; the robot adds the right one the next time it adds cards to that binder.
- Never give a fake card an `art`. Fakes always show the real photo.
- Always keep `photo`: it shows if the clean picture can't load. Never download card pictures into this repo.
- Commit with a message like `Card Vault: add 3 cards, update prices (2026-12-06)`, then push to `main`.


## Friends' binders (monthly)

Friends' binders live in `sites/card-vault/friends/<slug>/cards.json`. The Card Robot adds them by following `FRIENDS-ROBOT.md`, pricing every card as it adds it. In the monthly run, update every friend's prices with the same rules as section 2 (including the under-$1 rule), and set their top-level `updated`. Afterward, update that friend's entry in `friends/index.json`: `value` (sum, not counting fakes), `top` and `updated`. Don't change `status`, and skip a friend whose status is `working` or `waiting` (the robot is busy with them). Leave cards a friend took out alone; that list lives on the server.
