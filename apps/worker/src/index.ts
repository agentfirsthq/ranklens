import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import {
  addKeywords,
  appHistory,
  appKeywords,
  appRankings,
  boardHistory,
  competitors,
  collectionConfig,
  collectionStatus,
  ingest,
  keywordBoard,
  listMyApps,
  listStorefronts,
  maintenance,
  movers,
  NotFoundError,
  opportunities,
  pendingPairs,
  removeKeyword,
  reportMarkdown,
  seed,
  updateKeyword,
} from "./db";
import { collectAnywhere } from "./collector";
import { handleMcp } from "./mcp";
import type { Env } from "./types";
import type { Context, MiddlewareHandler } from "hono";
import type { StatusResponse } from "../../../shared/api";

const app = new Hono<{ Bindings: Env }>();

// Worker responses (API, admin, MCP); the SPA's own headers live in apps/web/public/_headers.
app.use("*", secureHeaders({ xFrameOptions: "DENY", strictTransportSecurity: "max-age=31536000; includeSubDomains" }));

// Bad input becomes a 400 with the message the UI shows; an unknown app becomes a 404.
async function withErrors(c: Context<{ Bindings: Env }>, run: () => Promise<unknown>) {
  try {
    return c.json(await run());
  } catch (err) {
    if (err instanceof NotFoundError) return c.json({ error: err.message }, 404);
    if (err instanceof SyntaxError) return c.json({ error: "Body must be JSON" }, 400);
    if (err instanceof Error) return c.json({ error: err.message }, 400);
    throw err;
  }
}

const sha256 = async (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

// Hashing first gives timingSafeEqual equal-length inputs, so neither content nor length leaks through timing.
async function hasToken(header: string | undefined, token: string | undefined): Promise<boolean> {
  if (!token || !header) return false;
  const [given, expected] = await Promise.all([sha256(header), sha256(`Bearer ${token}`)]);
  return crypto.subtle.timingSafeEqual(given, expected);
}

// One token guards reads and writes; /health and the SPA shell stay public and carry no data.
const requireToken: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (!(await hasToken(c.req.header("authorization"), c.env.ADMIN_TOKEN))) {
    return c.json({ error: "unauthorized" }, 401);
  }
  c.header("Cache-Control", "no-store");
  await next();
};

// Registered before the routes: Hono runs middleware in registration order.
app.use("/api/*", requireToken);
app.use("/admin/*", requireToken);

/* ------------------------------ API ------------------------------- */

app.get("/health", (c) => c.json({ ok: true, service: "ranklens", version: "0.1.0" }));

app.get("/api/apps", async (c) => c.json(await listMyApps(c.env.DB)));

app.get("/api/storefronts", async (c) => c.json(await listStorefronts(c.env.DB)));

app.get("/api/apps/:id/keywords", (c) => withErrors(c, () => appKeywords(c.env.DB, c.req.param("id"))));

app.get("/api/apps/:id/rankings", async (c) =>
  c.json(await appRankings(c.env.DB, c.req.param("id"), c.req.query("country")?.toUpperCase())),
);

app.get("/api/apps/:id/history", async (c) =>
  c.json(await appHistory(c.env.DB, c.req.param("id"), c.req.query("country")?.toUpperCase())),
);

app.get("/api/apps/:id/competitors", async (c) =>
  c.json(await competitors(c.env.DB, c.req.param("id"), c.req.query("country")?.toUpperCase())),
);

app.get("/api/keywords/:term/history", async (c) =>
  c.json(
    await boardHistory(
      c.env.DB,
      c.req.param("term"),
      (c.req.query("country") ?? "US").toUpperCase(),
      c.req.query("app") ?? "",
    ),
  ),
);

app.get("/api/apps/:id/report.md", async (c) => {
  const md = await reportMarkdown(c.env.DB, c.req.param("id"), c.req.query("country")?.toUpperCase());
  return c.text(md, 200, { "Content-Type": "text/markdown; charset=utf-8" });
});

app.get("/api/keywords/:term/board", async (c) =>
  c.json(
    await keywordBoard(
      c.env.DB,
      c.req.param("term"),
      (c.req.query("country") ?? "US").toUpperCase(),
    ),
  ),
);

app.get("/api/movers", async (c) => {
  const days = Number(c.req.query("days") ?? 7);
  if (!Number.isSafeInteger(days) || days < 1) {
    return c.json({ error: "days must be a positive integer" }, 400);
  }
  const keyword = c.req.query("keyword") ?? "";
  if (!keyword) return c.json({ error: "keyword is required" }, 400);
  return c.json(await movers(c.env.DB, keyword, (c.req.query("country") ?? "US").toUpperCase(), days));
});

app.get("/api/opportunities/:id", async (c) => {
  const top = Number(c.req.query("top") ?? 10);
  if (!Number.isSafeInteger(top) || top < 1) {
    return c.json({ error: "top must be a positive integer" }, 400);
  }
  return c.json(await opportunities(c.env.DB, c.req.param("id"), c.req.query("country")?.toUpperCase(), top));
});

app.get("/api/status", async (c) => {
  const body: StatusResponse = {
    ...(await collectionStatus(c.env.DB, c.req.query("date"))),
    ...collectionConfig(c.env),
  };
  return c.json(body);
});

/* ----------------------------- Admin ------------------------------ */

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

app.get("/admin/ping", (c) => c.json({ ok: true }));

app.post("/admin/seed", (c) => withErrors(c, async () => seed(c.env, await c.req.json())));

app.post("/admin/apps/:id/keywords", (c) =>
  withErrors(c, async () => {
    const body = await c.req.json<{ terms?: unknown; storefronts?: unknown }>();
    return addKeywords(c.env.DB, c.req.param("id"), asList(body.terms), asList(body.storefronts));
  }),
);

app.put("/admin/apps/:id/keywords/:term", (c) =>
  withErrors(c, async () => {
    const body = await c.req.json<{ term?: unknown; storefronts?: unknown }>();
    return updateKeyword(c.env.DB, c.req.param("id"), c.req.param("term"), {
      term: body.term,
      storefronts: asList(body.storefronts),
    });
  }),
);

app.delete("/admin/apps/:id/keywords/:term", (c) =>
  withErrors(c, () => removeKeyword(c.env.DB, c.req.param("id"), c.req.param("term"))),
);

app.post("/admin/collect", async (c) => {
  const n = Number(c.req.query("n") ?? collectionConfig(c.env).rpm);
  if (!Number.isSafeInteger(n) || n < 1 || n > 20) {
    return c.json({ error: "n must be an integer from 1 to 20" }, 400);
  }
  return c.json(await collectAnywhere(c.env, n));
});

// An outside fetcher asks iTunes from an IP that Apple does not rate-limit,
// then posts the raw results back; parsing and storage stay here.
app.get("/admin/pending", async (c) => {
  const n = Number(c.req.query("limit") ?? 20);
  if (!Number.isSafeInteger(n) || n < 1 || n > 100) {
    return c.json({ error: "limit must be an integer from 1 to 100" }, 400);
  }
  return c.json(await pendingPairs(c.env.DB, n));
});

app.post("/admin/ingest", (c) => withErrors(c, async () => ingest(c.env.DB, await c.req.json())));

/* ------------------------------ MCP ------------------------------- */

app.options("/mcp", (c) => handleMcp(c.req.raw, c.env));
app.post("/mcp", requireToken, (c) => handleMcp(c.req.raw, c.env));
app.get("/mcp", (c) => c.text("RankLens MCP endpoint. POST JSON-RPC here."));

/* ---------------------------- Scheduled --------------------------- */

export { Collector } from "./collector";

export default {
  fetch: app.fetch,

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (event.cron === "0 3 * * *") {
      ctx.waitUntil(maintenance(env));
      return;
    }
    ctx.waitUntil(collectAnywhere(env));
  },
};
