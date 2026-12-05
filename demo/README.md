# RankLens demo

Static build of the real dashboard (`apps/web`) with generated mock data instead of the Worker API.
Serving it needs no `pnpm install`, Vite or Worker:

```bash
cd ranklens/demo
python3 -m http.server 5182
# open http://localhost:5182  (?theme=light | ?theme=dark)
```

Everything except data loading is the production UI: app switching, storefront filter,
Rankings / Opportunities tabs, filter and sorting, the top-200 sheet with 7-day movers,
theme, density and storefront settings.

Data comes from `apps/web/src/lib/demo-api.ts` and is deterministic per app/keyword/storefront.

Rebuild after changing the dashboard (do not edit files here by hand):

```bash
pnpm --filter @ranklens/web build:demo
```
