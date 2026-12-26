# Baby YT

Installable web app (Android and iPhone). No build step.

## 1. Get an API key (free)
1. console.cloud.google.com -> new project.
2. Enable "YouTube Data API v3".
3. Credentials -> Create API key.
4. Restrict it: API = YouTube Data API v3; Websites = your site address followed by /*

## 2. Put it online
Upload this whole folder to any HTTPS static host (Netlify Drop, GitHub Pages, Cloudflare Pages).
To test on a computer: `python3 -m http.server 8000`, then open http://localhost:8000
Opening index.html directly as a file does not work.

## 3. Install
Open the site in Chrome -> menu -> "Add to Home screen". Enter age, PIN, limit and key.

## Rules by age
- Under 8: only videos marked "made for kids".
- 8 to 12: made for kids, or Education / Science.
- 13 and up: strict search (under 18) and the adult word list.
- Everyone: no Shorts, no age-restricted videos, no live streams.

## Limits
- YouTube allows 100 searches a day per project by default; feeds are cached for 12 hours.
- Ads and the player's own links are controlled by YouTube. A tap on them can leave the app.
- No filter is perfect. The PIN stops a child, not someone who clears the browser data.

## Tests
`node --test` (needs Node 18 or newer)
