export interface AppItem {
  id: string;
  name: string;
  developer: string;
  icon: string;
  keywords: number;
  storefronts: AppStorefront[];
}

export interface AppStorefront {
  code: string;
  keywords: number;
}

export interface AppKeyword {
  term: string;
  storefronts: string[];
}

export interface Storefront {
  code: string;
}

export interface RankRow {
  term: string;
  storefront: string;
  date: string;
  position: number | null;
  prev7: number | null;
  above: number | null;
}

export interface BoardRow {
  id: string;
  name: string;
  icon: string | null;
  position: number;
  prev7: number | null;
}

export interface MoverRow {
  id: string;
  name: string;
  position: number;
  prev: number;
  delta: number;
}

export interface OppRow {
  term: string;
  storefront: string;
  position: number | null;
  top5: number;
}

export interface Status {
  date: string | null;
  total: number;
  complete: number;
  pending: number;
}

/** Worker vars that drive collection; read-only from the dashboard. */
export interface CollectionConfig {
  rpm: number;
  retentionDays: number;
}

export type StatusResponse = Status & CollectionConfig;
