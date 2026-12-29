import { getStore } from "@netlify/blobs";
import { collect } from "../lib/stats-core.mjs";

const done = () => new Response(null, { status: 204 });

export default async (req, context) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  // Respect de « Do Not Track » et « Global Privacy Control » : rien n'est mesuré.
  if (req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return done();
  // Uniquement depuis le site lui-même.
  const origin = req.headers.get("origin");
  try { if (origin && new URL(origin).host !== new URL(req.url).host) return done(); } catch { return done(); }
  let body = {};
  try { body = JSON.parse(await req.text()); } catch { return done(); }
  try {
    await collect(getStore("stats"), {
      ip: context.ip || "",
      ua: req.headers.get("user-agent") || "",
      country: context.geo?.country?.code || "",
      body,
    });
  } catch (e) { console.error("collect", e); }
  return done();
};

export const config = { path: "/api/collect" };
