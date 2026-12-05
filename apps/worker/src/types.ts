import type { Collector } from "./collector";

export interface Env {
  DB: D1Database;
  COLLECTOR: DurableObjectNamespace<Collector>;
  RPM?: string;
  RETENTION_DAYS?: string;
  ADMIN_TOKEN?: string;
}

export interface ITunesApp {
  trackId: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
}
