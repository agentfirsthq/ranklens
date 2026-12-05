import { DurableObject } from "cloudflare:workers";
import { collect, type CollectResult } from "./db";
import type { Env } from "./types";

// Apple answers iTunes searches from most Cloudflare colos with 429, and Cron Triggers run
// in whichever colo Cloudflare picks. A Durable Object stays where it was created, so every
// tick fetches from one place. Probed 2026-12-05: eeur (VIE) got 200; wnam, enam, sam, weur,
// apac, oc and afr got 429. The hint applies only when the object is first created, so a
// new region needs a new name.
export class Collector extends DurableObject<Env> {
  async collect(limit?: number): Promise<CollectResult> {
    return collect(this.env, limit);
  }
}

export function collector(env: Env) {
  return env.COLLECTOR.get(env.COLLECTOR.idFromName("collector-eeur"), { locationHint: "eeur" });
}
