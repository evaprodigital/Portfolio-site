// Mesure d'audience maison, sans cookie, sans IP conservée.
// Ne conserve que des totaux par jour. La liste « seen » (empreintes du jour)
// n'existe que pendant la journée et est supprimée à minuit (UTC).
import { createHash, randomBytes } from "node:crypto";

export const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);
const OTHER = "_other";
const MIN_GROUP = 5; // un groupe de moins de 5 visiteurs est fondu dans « Autres »
const MAX_KEYS = 200;
const MAX_SEEN = 50000;

const emptyDay = () => ({ v: 0, pv: 0, dur: 0, pages: {}, co: {}, br: {}, os: {}, dev: {}, ref: {}, lang: {}, seen: [] });
const inc = (o, k, n = 1) => {
  if (!(k in o) && Object.keys(o).length >= MAX_KEYS) k = OTHER;
  o[k] = (o[k] || 0) + n;
};

export function parseUA(ua = "") {
  const bot = /bot|crawl|spider|slurp|headless|preview|curl|wget|python|node-fetch|monitor|lighthouse/i.test(ua);
  let br = OTHER;
  if (/edg\//i.test(ua)) br = "Edge";
  else if (/opr\/|opera/i.test(ua)) br = "Opera";
  else if (/firefox|fxios/i.test(ua)) br = "Firefox";
  else if (/chrome|crios/i.test(ua)) br = "Chrome";
  else if (/safari/i.test(ua)) br = "Safari";
  let os = OTHER;
  if (/windows/i.test(ua)) os = "Windows";
  else if (/android/i.test(ua)) os = "Android";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/linux|cros/i.test(ua)) os = "Linux";
  const dev = /ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) ? "tablet" : /mobi|iphone|android/i.test(ua) ? "mobile" : "desktop";
  return { bot, br, os, dev };
}

async function readJSON(store, key) {
  try { return (await store.get(key, { type: "json" })) || null; } catch { return null; }
}

async function compact(store, day) {
  const doc = await readJSON(store, "day/" + day);
  if (doc && doc.seen && doc.seen.length) {
    doc.seen = [];
    await store.setJSON("day/" + day, doc);
  }
}

// Clé du jour : change chaque jour, l'ancienne est écrasée, donc plus aucune empreinte ne peut être recalculée.
async function saltFor(store, day) {
  const s = await readJSON(store, "salt");
  if (s && s.day === day) return s.val;
  if (s && s.day) await compact(store, s.day);
  const val = randomBytes(32).toString("hex");
  await store.setJSON("salt", { day, val });
  return val;
}

export async function rotate(store, now = new Date()) {
  await saltFor(store, dayOf(now));
}

const clean = (v, re, max) => (typeof v === "string" && v.length <= max && re.test(v) ? v : "");

export async function collect(store, { ip = "", ua = "", country = "", body = {}, now = new Date() }) {
  const { bot, br, os, dev } = parseUA(ua);
  if (bot || !ip) return false;
  const day = dayOf(now);
  const salt = await saltFor(store, day);
  const h = createHash("sha256").update(salt + "|" + ip + "|" + ua).digest("base64url").slice(0, 22);
  const key = "day/" + day;
  const doc = (await readJSON(store, key)) || emptyDay();
  if (body.t === "v") {
    const p = clean(body.p, /^\/[\w\-/]*$/, 80) || "/";
    inc(doc.pages, p);
    doc.pv++;
    if (!doc.seen.includes(h)) {
      if (doc.seen.length < MAX_SEEN) doc.seen.push(h);
      doc.v++;
      inc(doc.co, /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : OTHER);
      inc(doc.br, br); inc(doc.os, os); inc(doc.dev, dev);
      inc(doc.ref, clean(body.r, /^[a-z0-9.-]+$/i, 60).toLowerCase() || "");
      inc(doc.lang, clean(body.l, /^[a-z]{2}$/i, 2).toLowerCase() || OTHER);
    }
  } else if (body.t === "d") {
    const s = Number(body.s);
    if (doc.seen.includes(h) && s > 0) doc.dur += Math.min(Math.round(s), 1800);
  } else return false;
  await store.setJSON(key, doc);
  return true;
}

const RANGES = { "7d": 7, "30d": 30, "12m": 365, all: 100000 };

function group(map, thresholdOn = true) {
  let other = 0;
  const out = [];
  for (const [k, n] of Object.entries(map)) {
    if (thresholdOn && n < MIN_GROUP) other += n;
    else out.push({ k, n });
  }
  out.sort((a, b) => b.n - a.n);
  if (other) {
    const e = out.find((x) => x.k === OTHER);
    if (e) e.n += other; else out.push({ k: OTHER, n: other });
  }
  return out;
}

export async function aggregate(store, range = "30d", now = new Date()) {
  const days = RANGES[range] || 30;
  const list = await store.list({ prefix: "day/" });
  const keys = list.blobs.map((b) => b.key).sort();
  const since = new Date(now); since.setUTCDate(since.getUTCDate() - (days - 1));
  const from = dayOf(since);
  const docs = (await Promise.all(keys.filter((k) => k.slice(4) >= from).map(async (k) => [k.slice(4), await readJSON(store, k)]))).filter((x) => x[1]);
  const tot = { v: 0, pv: 0, dur: 0 };
  const acc = { co: {}, br: {}, os: {}, dev: {}, ref: {}, lang: {}, pages: {} };
  const byDay = {};
  for (const [d, doc] of docs) {
    tot.v += doc.v; tot.pv += doc.pv; tot.dur += doc.dur;
    byDay[d] = { v: doc.v, pv: doc.pv };
    for (const f of Object.keys(acc)) for (const [k, n] of Object.entries(doc[f] || {})) acc[f][k] = (acc[f][k] || 0) + n;
  }
  const first = docs.length ? docs[0][0] : dayOf(now);
  const start = range === "all" ? first : from;
  const series = [];
  for (let d = new Date(start + "T00:00:00Z"); dayOf(d) <= dayOf(now); d.setUTCDate(d.getUTCDate() + 1)) {
    const k = dayOf(d);
    series.push({ d: k, v: byDay[k]?.v || 0, pv: byDay[k]?.pv || 0 });
  }
  return {
    updated: now.toISOString(),
    range,
    visitors: tot.v,
    views: tot.pv,
    avg: tot.v ? Math.round(tot.dur / tot.v) : 0,
    series,
    co: group(acc.co), br: group(acc.br), os: group(acc.os), dev: group(acc.dev), ref: group(acc.ref), lang: group(acc.lang),
    pages: group(acc.pages, false).slice(0, 10),
  };
}
