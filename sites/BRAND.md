# Max's World: brand guide

Read this before building or changing anything in `sites/`.

Max's World (`index.html` at the repo root) is Max's one home page. It lists his websites and games together in the Max brand: clean, professional and kid-friendly, **not pixelated**. The individual **games** keep their own arcade/pixel look, because that's their topic, and so does the optional arcade screen at `games/`. Max's **websites** (`sites/`) should feel professionally made, and still friendly and fun for a kid.

## 1. Every website looks like its topic

Design each site around its subject, the way a real company would. **No pixel art, pixel fonts (like Press Start 2P) or arcade styling unless Max asks for a pixel look.**

| Topic | Feels like |
|---|---|
| Pokémon cards | A bright trading-card game: card shapes, type colors, rarity badges, binder pages |
| Capybaras or other animals | A nature or zoo field guide: warm earthy colors, fact cards, habitat sections |
| Kids news | A newspaper or news site: big headlines, columns, dates, "Top story" |
| Book reports (for example Dog Man) | The book's feel, such as comic panels and speech bubbles, drawn with Max's own original art and words |
| Sports | A team or league site: scores, standings, player cards |

Evoke the topic with **original** graphics, colors and layouts. Never copy official logos, characters, character art, screenshots or brand fonts. Use Max's own photos and drawings for pictures of real things he owns.

## 2. Shared pieces on every site (the "Max" brand)

- **Logo:** `sites/brand/max-logo.svg` (a blue rounded "M" badge with a yellow spark).
- **Top link:** `◀ Max's World` back to the home page (`../../` from `sites/<slug>/`).
- **Footer badge:** the logo plus "Made by Max · Max's World", linking to the home page.
- Everything else (colors, fonts, layout) belongs to the topic.

## 3. Home page (`index.html`)

- **Colors:** ink `#18213d`, cream background `#fff9f0`, blue `#2f6bff`, yellow `#ffc83d`, coral `#ff6b5b`, mint `#19b394`.
- **Fonts:** Fredoka for headings and Nunito for body text (Google Fonts).
- **Voice:** first person, as Max ("I make websites about…"). Use short, cheerful, clear sentences.
- Don't add Max's age, school or other personal details. "Max" is enough.

## 4. Quality bar

- Build for phones first. Test at 390 px, 768 px (iPad) and 1280 px wide with no sideways scrolling.
- **Max uses an older iPad.** Don't rely on flex `gap`, `aspect-ratio`, `inset`, or `clamp()` without a fallback. Use margins, the padding-top trick for image ratios, `top/right/bottom/left`, and a plain size before any `clamp()`.
- Use readable contrast, real buttons and links, and alt text on images.
- Keep images small: crop and compress photos (aim for about 100 KB or less).
- Give each site its own `og:` preview image and a favicon.

## 5. Adding a new website

1. Build it in `sites/<slug>/`.
2. Add it to the "My websites" section of the home page (`index.html`). Use the `.feature` layout for the newest site and update the counts in the hero.
3. Make a preview image in `previews/` and `previews/og/`.
4. Update Dad's gallery at `rrolfe/Websites` (preview image and card).

New **games** go in `games/<slug>/`. Add them to the top of "My games" on the home page (with a "New" badge) and to the arcade screen at `games/index.html`.
