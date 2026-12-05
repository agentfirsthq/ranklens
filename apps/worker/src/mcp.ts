import type { Env } from "./types";
import {
  appRankings,
  collectionStatus,
  keywordBoard,
  listMyApps,
  movers,
  opportunities,
} from "./db";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
};

const TOOLS = [
  {
    name: "list_apps",
    description: "List all tracked own apps with store id, name and keyword count.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "app_rankings",
    description:
      "Current keyword positions for one app (latest completed snapshot) with 7-day delta and how many apps sit above it.",
    inputSchema: {
      type: "object",
      properties: {
        app: { type: "string", description: "App Store id, e.g. 1234567890" },
        country: { type: "string", description: "Optional storefront code, e.g. US" },
      },
      required: ["app"],
      additionalProperties: false,
    },
  },
  {
    name: "keyword_board",
    description: "The full top-200 for a keyword in a storefront, with each app's 7-day delta.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string" },
        country: { type: "string", description: "Storefront code, e.g. US" },
      },
      required: ["keyword", "country"],
      additionalProperties: false,
    },
  },
  {
    name: "movers",
    description: "Biggest risers and fallers among the top-200 for a keyword over N days.",
    inputSchema: {
      type: "object",
      properties: {
        keyword: { type: "string" },
        country: { type: "string" },
        days: { type: "integer", minimum: 1, description: "Look-back window, default 7" },
      },
      required: ["keyword", "country"],
      additionalProperties: false,
    },
  },
  {
    name: "opportunities",
    description:
      "Keywords where the app is outside the top N (or not ranked) while competitors hold top-5 slots.",
    inputSchema: {
      type: "object",
      properties: {
        app: { type: "string" },
        country: { type: "string" },
        top: { type: "integer", minimum: 1, description: "Top threshold, default 10" },
      },
      required: ["app"],
      additionalProperties: false,
    },
  },
  {
    name: "collection_status",
    description: "How much of a day's snapshot has been collected (total / complete / pending).",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "YYYY-MM-DD, defaults to latest" },
      },
      additionalProperties: false,
    },
  },
];

function jsonRpc(id: unknown, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), {
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function rpcError(id: unknown, code: number, message: string): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }), {
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

async function callTool(name: string, args: Record<string, unknown>, env: Env): Promise<unknown> {
  switch (name) {
    case "list_apps":
      return listMyApps(env.DB);
    case "app_rankings": {
      const app = String(args.app ?? "");
      if (!app) throw new Error("app is required");
      const country = args.country ? String(args.country).toUpperCase() : undefined;
      return { app, country: country ?? null, rows: await appRankings(env.DB, app, country) };
    }
    case "keyword_board": {
      const keyword = String(args.keyword ?? "");
      const country = String(args.country ?? "US").toUpperCase();
      if (!keyword) throw new Error("keyword is required");
      return { keyword, country, rows: await keywordBoard(env.DB, keyword, country) };
    }
    case "movers": {
      const keyword = String(args.keyword ?? "");
      const country = String(args.country ?? "US").toUpperCase();
      const days = Number(args.days ?? 7);
      if (!Number.isSafeInteger(days) || days < 1) throw new Error("days must be a positive integer");
      if (!keyword) throw new Error("keyword is required");
      return { keyword, country, days, rows: await movers(env.DB, keyword, country, days) };
    }
    case "opportunities": {
      const app = String(args.app ?? "");
      if (!app) throw new Error("app is required");
      const country = args.country ? String(args.country).toUpperCase() : undefined;
      const top = Number(args.top ?? 10);
      if (!Number.isSafeInteger(top) || top < 1) throw new Error("top must be a positive integer");
      return {
        app,
        country: country ?? null,
        top,
        rows: await opportunities(env.DB, app, country, top),
      };
    }
    case "collection_status":
      return collectionStatus(env.DB, args.date ? String(args.date) : undefined);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function handleMcp(req: Request, env: Env): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS });
  }
  if (req.method !== "POST") {
    return new Response("MCP endpoint: send JSON-RPC over POST.", {
      status: 405,
      headers: CORS,
    });
  }

  let message: Record<string, unknown>;
  try {
    message = (await req.json()) as Record<string, unknown>;
  } catch {
    return rpcError(null, -32700, "Parse error");
  }

  const id = message.id ?? null;
  const method = String(message.method ?? "");
  const params = (message.params ?? {}) as Record<string, unknown>;

  if (method.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers: CORS });
  }

  switch (method) {
    case "initialize":
      return jsonRpc(id, {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "ranklens", version: "0.1.0" },
      });
    case "ping":
      return jsonRpc(id, {});
    case "tools/list":
      return jsonRpc(id, { tools: TOOLS });
    case "tools/call": {
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = await callTool(name, args, env);
        return jsonRpc(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        });
      } catch (err) {
        return jsonRpc(id, {
          content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
          isError: true,
        });
      }
    }
    default:
      return rpcError(id, -32601, `Unknown method: ${method}`);
  }
}
