import type { ITunesApp } from "./types";

const UA = "RankLens/0.1";

export class RateLimitedError extends Error {}

export async function searchApps(term: string, country: string): Promise<ITunesApp[]> {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("country", country.toUpperCase());
  url.searchParams.set("entity", "software");
  url.searchParams.set("limit", "200");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": UA, Accept: "application/json" },
  });
  if (res.status === 429) {
    throw new RateLimitedError(`iTunes search 429 for "${term}" [${country}]`);
  }
  if (!res.ok) {
    throw new Error(`iTunes search ${res.status} for "${term}" [${country}]`);
  }
  const data = (await res.json()) as { results?: ITunesApp[] };
  if (!Array.isArray(data.results)) throw new Error("iTunes search response is missing results");
  return data.results;
}

export async function lookupApp(id: string, country = "us"): Promise<ITunesApp | null> {
  const url = new URL("https://itunes.apple.com/lookup");
  url.searchParams.set("id", id);
  url.searchParams.set("country", country);

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": UA, Accept: "application/json" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { results?: ITunesApp[] };
  return data.results?.[0] ?? null;
}
