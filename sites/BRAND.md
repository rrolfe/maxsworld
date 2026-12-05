# Max's Websites: brand guide

Read this before building or changing anything in `sites/`.

Max's **games** (`games/`, the Max's World arcade) use a pixel/arcade look. Max's **websites** (`sites/`) do not. They should feel professionally made, and still friendly and fun for a kid.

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
- **Top link:** `◀ Max's Websites` back to `sites/` (`../`).
- **Footer badge:** the logo plus "Made by Max · Max's Websites", linking to `../`.
- Everything else (colors, fonts, layout) belongs to the topic.

## 3. Hub page (`sites/index.html`)

- **Colors:** ink `#18213d`, cream background `#fff9f0`, blue `#2f6bff`, yellow `#ffc83d`, coral `#ff6b5b`, mint `#19b394`.
- **Fonts:** Fredoka for headings and Nunito for body text (Google Fonts).
- **Voice:** first person, as Max ("I make websites about…"). Use short, cheerful, clear sentences.
- Don't add Max's age, school or other personal details. "Max" is enough.

## 4. Quality bar

- Build for phones first. Test at 390 px and 1280 px wide with no sideways scrolling.
- Use readable contrast, real buttons and links, and alt text on images.
- Keep images small: crop and compress photos (aim for about 100 KB or less).
- Give each site its own `og:` preview image and a favicon.

## 5. Adding a new website

1. Build it in `sites/<slug>/`.
2. Add a card for it to the hub page. Use the `.feature` layout for the newest site and update the counts.
3. Make a preview image in `previews/` and `previews/og/`.
4. Add it to the Max's World home page ("Websites" zone and the "Everything Max made" list).
5. Update Dad's gallery at `rrolfe/Websites` (preview image and card).
