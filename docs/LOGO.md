# RankLens logo

A plum glass lens with three coral bars climbing inside it: a keyword watched under the lens, an app rising to #1. The app icon is a glossy raster; the favicon, sidebar mark and lockup use a flat SVG of the same shape so it stays sharp at 16 px.

- `docs/app-icon.webp` (1024 × 1024) is the master app icon, generated with Codex image generation. Every PNG app icon is cut from it.
- `logo-mark.svg`: the flat mark on a transparent background, a plum lens (#8E1F52 to #3E0828) with a coral rim and three coral bars. It is the SVG favicon and the sidebar mark; keep the image alt empty when adjacent text names the product.
- `icon.svg`: the flat mark on a rounded coral-to-red tile (#F86F53 to #C41F3A, rx 14), for the manifest's scalable icon.
- `logo.svg`: the horizontal lockup, the mark plus a path-outlined lowercase "ranklens", so no font is downloaded. The ink is #1F1C19 and switches to #FBFAF7 under `prefers-color-scheme: dark`.
- Coral #E2574A stays the only brand color in the UI; the plum appears only inside the mark.
- The sources live in `apps/web/public/`. The demo copies them on `pnpm --filter @ranklens/web build:demo`, so never edit the copies in `demo/`.

## Site metadata assets

- `favicon.ico` (16, 32, 48): from `logo-mark.svg`.
- `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`: the master, resized. iOS and the browser apply their own mask.
- `icon-maskable-512.png`: the master at 78 % on a blurred copy of itself, so the lens stays inside the maskable safe zone.
- `og-image.png` (1200 × 630): rendered from `docs/og-image.html`.

Regenerate after a logo change, from the repo root:

```bash
P=apps/web/public M=docs/app-icon.webp
for s in 16 32 48; do rsvg-convert -w $s -h $s $P/logo-mark.svg > /tmp/fav-$s.png; done
magick /tmp/fav-16.png /tmp/fav-32.png /tmp/fav-48.png $P/favicon.ico
magick $M -resize 180x180 -strip $P/apple-touch-icon.png
magick $M -resize 192x192 -strip $P/icon-192.png
magick $M -resize 512x512 -strip $P/icon-512.png
magick \( $M -resize 512x512 -virtual-pixel mirror -blur 0x40 \) \
  \( $M -resize 400x400 \( -size 400x400 xc:black -fill white -draw "circle 200,200 200,8" -blur 0x6 \) \
     -alpha off -compose CopyOpacity -composite \) \
  -compose over -gravity center -composite -strip $P/icon-maskable-512.png
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1200,630 --virtual-time-budget=3000 \
  --screenshot=$PWD/$P/og-image.png "file://$PWD/docs/og-image.html"
```
