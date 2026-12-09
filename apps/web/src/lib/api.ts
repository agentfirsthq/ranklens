import type {
  AppHistory,
  AppItem,
  BoardHistory,
  CompetitorRow,
  AppKeyword,
  BoardRow,
  MoverRow,
  OppRow,
  RankRow,
  StatusResponse,
  Storefront,
} from '../../../../shared/api';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const TOKEN_KEY = 'ranklens.adminToken';

let memoryToken = '';

// localStorage keeps the token across visits; the in-memory copy covers browsers that block storage.
export const adminToken = {
  get: (): string => {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? memoryToken;
    } catch {
      return memoryToken;
    }
  },
  set: (token: string) => {
    memoryToken = token;
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage blocked: the in-memory copy is enough for this page load.
    }
  },
};

async function request<T>(method: string, path: string, body?: unknown, token = adminToken.get()): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    const detail = await res.json().then((j: { error?: string }) => j.error).catch(() => undefined);
    throw new ApiError(detail ?? `${res.status} ${res.statusText} · ${path}`, res.status);
  }
  return (await res.json()) as T;
}

const get = <T,>(path: string) => request<T>('GET', path);
const keywordPath = (app: string, term?: string) =>
  `/admin/apps/${encodeURIComponent(app)}/keywords${term === undefined ? '' : `/${encodeURIComponent(term)}`}`;

const countryQuery = (country?: string) =>
  country ? `?country=${encodeURIComponent(country)}` : '';

export const api = {
  apps: () => get<AppItem[]>('/api/apps'),
  storefronts: () => get<Storefront[]>('/api/storefronts'),
  status: () => get<StatusResponse>('/api/status'),

  rankings: (app: string, country?: string) =>
    get<RankRow[]>(`/api/apps/${encodeURIComponent(app)}/rankings${countryQuery(country)}`),

  opportunities: (app: string, country?: string) =>
    get<OppRow[]>(`/api/opportunities/${encodeURIComponent(app)}${countryQuery(country)}`),

  board: (keyword: string, country: string) =>
    get<BoardRow[]>(
      `/api/keywords/${encodeURIComponent(keyword)}/board?country=${encodeURIComponent(country)}`,
    ),

  keywords: (app: string) => get<AppKeyword[]>(`/api/apps/${encodeURIComponent(app)}/keywords`),

  checkToken: (token: string) => request<{ ok: true }>('GET', '/admin/ping', undefined, token),

  addKeywords: (app: string, terms: string[], storefronts: string[]) =>
    request<AppKeyword[]>('POST', keywordPath(app), { terms, storefronts }),

  updateKeyword: (app: string, term: string, next: { term: string; storefronts: string[] }) =>
    request<AppKeyword[]>('PUT', keywordPath(app, term), next),

  removeKeyword: (app: string, term: string) => request<AppKeyword[]>('DELETE', keywordPath(app, term)),

  history: (app: string, country?: string) =>
    get<AppHistory>(`/api/apps/${encodeURIComponent(app)}/history${countryQuery(country)}`),

  competitors: (app: string, country?: string) =>
    get<CompetitorRow[]>(`/api/apps/${encodeURIComponent(app)}/competitors${countryQuery(country)}`),

  boardHistory: (keyword: string, country: string, app: string) =>
    get<BoardHistory>(
      `/api/keywords/${encodeURIComponent(keyword)}/history?country=${encodeURIComponent(country)}&app=${encodeURIComponent(app)}`,
    ),

  movers: (keyword: string, country: string) =>
    get<MoverRow[]>(
      `/api/movers?keyword=${encodeURIComponent(keyword)}&country=${encodeURIComponent(country)}`,
    ),
};
