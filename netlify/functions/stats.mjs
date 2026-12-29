import { getStore } from "@netlify/blobs";
import { aggregate } from "../lib/stats-core.mjs";

export default async (req) => {
  const range = new URL(req.url).searchParams.get("range") || "30d";
  try {
    const data = await aggregate(getStore("stats"), ["7d", "30d", "12m", "all"].includes(range) ? range : "30d");
    return new Response(JSON.stringify(data), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" },
    });
  } catch (e) {
    console.error("stats", e);
    return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
  }
};

export const config = { path: "/api/stats" };
