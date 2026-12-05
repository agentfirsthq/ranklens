import { DurableObject } from "cloudflare:workers";
import { collect, type CollectResult } from "./db";
import type { Env } from "./types";

// Apple answers iTunes searches from most Cloudflare colos with 429, and which colos it blocks
// changes over hours (2026-12-05: eeur got 200 until 14:47 UTC, then 429). A Durable Object stays
// where it was first created, so one object per region gives a fixed egress per region, and each
// tick walks the regions until one is not rate-limited.
export class Collector extends DurableObject<Env> {
  async collect(limit?: number): Promise<CollectResult> {
    return collect(this.env, limit);
  }
}

const REGIONS = ["eeur", "weur", "me", "enam", "wnam", "sam", "apac", "oc", "afr"] as const;

// A rate-limited tick stops at its first 429, so moving to the next region never repeats a pair.
export async function collectAnywhere(env: Env, limit?: number): Promise<CollectResult & { region: string }> {
  let last: CollectResult = { collected: 0, failed: 0, rateLimited: true };
  for (const region of REGIONS) {
    const stub = env.COLLECTOR.get(env.COLLECTOR.idFromName(`collector-${region}`), { locationHint: region });
    last = await stub.collect(limit);
    if (!last.rateLimited || last.collected > 0) return { ...last, region };
  }
  // Last resort: the colo running this request or cron tick, which differs from tick to tick.
  last = await collect(env, limit);
  return { ...last, region: last.rateLimited && last.collected === 0 ? "none" : "local" };
}
