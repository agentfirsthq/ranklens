# RankLens logo

A magnifier with three steps climbing toward the lens center: a keyword watched under the lens, an app rising to #1. The ring and the handle share one 8-unit weight on the 64 grid. The steps keep a 4-unit gap from the ring, so the shape holds at 16 px.

- Use `icon.svg` for the favicon and the square app icon. The mark is #FFF7F5 on a rounded coral tile (#E2574A, rx 14), scaled to 75 % and centered.
- Use `logo-mark.svg` for the transparent coral mark. The sidebar shows it at 24 × 24 px beside the live "rank.lens" wordmark. Keep the image alt empty when the adjacent text names the product.
- Use `logo.svg` for the horizontal lockup: the mark plus a path-outlined lowercase "ranklens", so no font is downloaded. The ink is #1F1C19 and switches to #FBFAF7 under `prefers-color-scheme: dark`.
- Coral is the only brand color (oklch 0.66 0.19 28). Do not add gradients, shadows or a second hue.
- The sources live in `apps/web/public/`. The demo copies them on `pnpm --filter @ranklens/web build:demo`, so never edit the copies in `demo/`.

## Site metadata assets

`apps/web/public/` also holds the raster assets that `index.html` links:

- `favicon.ico` (16, 32, 48), `icon-192.png`, `icon-512.png`: from `icon.svg`.
- `apple-touch-icon.png` (180): `icon.svg` without the rounded corners, since iOS applies its own mask.
- `icon-maskable-512.png`: the mark at 60 % so it stays inside the maskable safe zone.
- `og-image.png` (1200 × 630): rendered from `docs/og-image.html` with the brand fonts.

Regenerate after a logo change, from the repo root:

```bash
P=apps/web/public
sed 's/ rx="14"//' $P/icon.svg > /tmp/icon-square.svg
sed -e 's/ rx="14"//' -e 's/translate(6 6) scale(.84)/translate(12.8 12.8) scale(.6)/' $P/icon.svg > /tmp/icon-maskable.svg
rsvg-convert -w 180 -h 180 /tmp/icon-square.svg > $P/apple-touch-icon.png
rsvg-convert -w 192 -h 192 $P/icon.svg > $P/icon-192.png
rsvg-convert -w 512 -h 512 $P/icon.svg > $P/icon-512.png
rsvg-convert -w 512 -h 512 /tmp/icon-maskable.svg > $P/icon-maskable-512.png
for s in 16 32 48; do rsvg-convert -w $s -h $s $P/icon.svg > /tmp/fav-$s.png; done
magick /tmp/fav-16.png /tmp/fav-32.png /tmp/fav-48.png $P/favicon.ico
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 \
  --screenshot=$PWD/$P/og-image.png "file://$PWD/docs/og-image.html"
```
