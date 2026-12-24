import * as pages from "./pages.js";
import { signedIn } from "./access.js";
import { COLORS, LIMITS, checkDrawing } from "./rules.js";

const PAGE_SIZE = 60;
const FIELDS = "id, pixels, name, author, density, submitted_at, status";
const PUBLIC = "id, pixels, name, author, density, submitted_at AS submittedAt";
// cloudflareinsights.com is the cookie-free visitor counter Cloudflare adds to jkwoo.dev sites.
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "content-security-policy": "default-src 'none'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; img-src 'self'; "
    + "style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
    + "form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
};
const send = (body, status = 200, headers = {}) =>
  new Response(body, { status, headers: { ...HEADERS, ...headers } });
const notFound = text => send(pages.message("Not found", text), 404);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/review") return await review(request, env, url);
      if (request.method === "POST" && url.pathname === "/api/submit") return await submit(request, env);
      if (!["GET", "HEAD"].includes(request.method)) return send("Not allowed", 405);
      return await browse(request, env, url);
    } catch (error) {
      console.error(error);
      return url.pathname.startsWith("/api/")
        ? Response.json({ error: "Something went wrong. Please try again later." }, { status: 500 })
        : send(pages.message("Sorry", "Pixels is resting. Please try again later."), 500);
    }
  },

  // Once a day: forget yesterday's posting counts and delete old declined drawings.
  async scheduled(event, env) {
    const today = new Date().toISOString().slice(0, 10);
    const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM posts_today WHERE day < ?").bind(today),
      env.DB.prepare("DELETE FROM day_salt WHERE day < ?").bind(today),
      env.DB.prepare("DELETE FROM drawings WHERE status = 'declined' AND decided_at < ?").bind(monthAgo),
    ]);
  },
};

const myKey = request =>
  /(?:^|;\s*)pixels_me=([0-9a-f-]{36})/.exec(request.headers.get("cookie") || "")?.[1] ?? "";

// Approved drawings, plus the visitor's own that are still waiting.
const VISIBLE = "(status = 'approved' OR (status = 'pending' AND owner = ?))";

async function list(env, me, url, { where = "1", values = [], order = "submitted_at DESC, id DESC" }) {
  const page = Math.min(Math.max(parseInt(url.searchParams.get("page")) || 1, 1), 1000);
  const { results } = await env.DB.prepare(
    `SELECT ${FIELDS} FROM drawings WHERE ${VISIBLE} AND ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .bind(me, ...values, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE).all();
  const query = Object.fromEntries(["q", "sort"].flatMap(k =>
    url.searchParams.get(k) ? [[k, url.searchParams.get(k)]] : []));
  return {
    drawings: results.slice(0, PAGE_SIZE),
    paging: { page, more: results.length > PAGE_SIZE, path: url.pathname, query },
  };
}

async function browse(request, env, url) {
  const me = myKey(request);
  const [, first, second, extra] = url.pathname.split("/");
  const asc = url.searchParams.get("sort") !== "descending";

  if (url.pathname === "/") {
    const search = (url.searchParams.get("q") || "").trim().slice(0, LIMITS.name);
    const found = await list(env, me, url, search
      ? { where: "instr(lower(name), lower(?)) > 0", values: [search] } : {});
    return send(pages.home({ ...found, search }));
  }
  if (url.pathname === "/submit") return send(pages.submit());
  if (url.pathname === "/time") {
    return send(pages.filtered({
      ...await list(env, me, url, { order: asc ? "submitted_at DESC, id DESC" : "submitted_at, id" }),
      title: asc ? "Newest to oldest" : "Oldest to newest",
      footer: pages.sortFooter("/time", asc),
    }));
  }
  if (url.pathname === "/density") {
    return send(pages.filtered({
      ...await list(env, me, url, { order: asc ? "density, id" : "density DESC, id" }),
      title: asc ? "Sparsest to densest" : "Densest to sparsest",
      footer: pages.sortFooter("/density", asc),
    }));
  }
  if (first === "color" && extra === undefined && Object.hasOwn(COLORS, second)) {
    return send(pages.filtered({
      ...await list(env, me, url, { where: "instr(pixels, ?) > 0", values: [COLORS[second]] }),
      title: `${second} pictures`,
      footer: pages.colorFooter(second),
    }));
  }
  if (url.pathname === "/authors") {
    const { results } = await env.DB.prepare(
      `SELECT author FROM drawings WHERE ${VISIBLE} GROUP BY lower(author) ORDER BY min(id) LIMIT 500`).bind(me).all();
    return send(pages.authors(results.map(r => r.author)));
  }
  if (first === "authors" && second && extra === undefined) {
    let author;
    try { author = decodeURIComponent(second); } catch { return notFound("This page doesn't exist."); }
    const found = await list(env, me, url, { where: "lower(author) = lower(?)", values: [author] });
    if (!found.drawings.length) return notFound("Nobody by that name has drawn anything yet.");
    return send(pages.filtered({
      ...found, title: `Pictures by ${found.drawings[0].author}`, footer: pages.authorFooter(),
    }));
  }
  if (url.pathname === "/random") {
    const drawing = await env.DB.prepare(
      `SELECT ${FIELDS} FROM drawings WHERE status = 'approved' ORDER BY random() LIMIT 1`).first();
    return drawing ? send(pages.picture(drawing)) : notFound("Nothing here yet.");
  }
  if (url.pathname === "/api/all") {
    const { results } = await env.DB.prepare(
      `SELECT ${PUBLIC} FROM drawings WHERE status = 'approved' ORDER BY submitted_at DESC, id DESC LIMIT 500`).all();
    return Response.json(results);
  }
  const apiId = /^\/api\/id\/(\d{1,12})$/.exec(url.pathname);
  if (apiId) {
    const drawing = await env.DB.prepare(
      `SELECT ${PUBLIC} FROM drawings WHERE status = 'approved' AND id = ?`).bind(Number(apiId[1])).first();
    return drawing ? Response.json(drawing) : sorry("This drawing doesn't exist.", 404);
  }
  if (first === "id" && extra === undefined && /^\d{1,12}$/.test(second)) {
    const drawing = await env.DB.prepare(
      `SELECT ${FIELDS} FROM drawings WHERE ${VISIBLE} AND id = ?`).bind(me, Number(second)).first();
    return drawing ? send(pages.picture(drawing)) : notFound("This drawing doesn't exist.");
  }
  return notFound("This page doesn't exist.");
}

const sorry = (error, status) => Response.json({ error }, { status });

async function submit(request, env) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return sorry("Send JSON.", 415);
  const text = await readShort(request, LIMITS.body);
  if (text === null) return sorry("That's too big.", 413);
  let body;
  try { body = JSON.parse(text); } catch { return sorry("Send JSON.", 400); }
  const { drawing, error } = checkDrawing(body);
  if (error) return sorry(error, 400);

  const address = network(request.headers.get("cf-connecting-ip") || "local");
  if (!(await env.PER_MINUTE.limit({ key: address })).success) {
    return sorry("That's a lot of drawings at once. Try again in a minute.", 429);
  }
  if (!await countPost(env, address)) {
    return sorry(`You can submit ${LIMITS.perDay} drawings a day. Come back tomorrow!`, 429);
  }

  const me = myKey(request) || crypto.randomUUID();
  const saved = await env.DB.prepare(
    `INSERT INTO drawings (pixels, name, author, density, submitted_at, owner)
     SELECT ?, ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM drawings WHERE status = 'pending') < ?
     RETURNING id`)
    .bind(drawing.pixels, drawing.name, drawing.author, drawing.density,
      new Date().toISOString(), me, LIMITS.waiting).first();
  if (!saved) return sorry("Too many drawings are waiting for approval right now. Try again another day.", 503);
  return Response.json({ id: saved.id }, {
    headers: { "set-cookie": `pixels_me=${me}; Path=/; Max-Age=${90 * 86400}; HttpOnly; Secure; SameSite=Lax` },
  });
}

async function readShort(request, max) {
  let text = "";
  const decoder = new TextDecoder();
  for await (const chunk of request.body ?? []) {
    text += decoder.decode(chunk, { stream: true });
    if (text.length > max) return null;
  }
  return text;
}

// One home usually has a whole IPv6 /64, so count that as one visitor.
function network(ip) {
  if (!ip.includes(":")) return ip;
  const [left, right] = ip.split("::");
  const head = left.split(":").filter(Boolean);
  const tail = right === undefined ? [] : right.split(":").filter(Boolean);
  const full = right === undefined ? head : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail];
  return full.slice(0, 4).join(":");
}

async function countPost(env, address) {
  const day = new Date().toISOString().slice(0, 10);
  const [, { results: [{ salt }] }] = await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO day_salt VALUES (?, ?)").bind(day, crypto.randomUUID()),
    env.DB.prepare("SELECT salt FROM day_salt WHERE day = ?").bind(day),
  ]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt} ${address}`));
  const visitor = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
  return await env.DB.prepare(
    `INSERT INTO posts_today VALUES (?, ?, 1)
     ON CONFLICT (day, visitor) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n`)
    .bind(day, visitor, LIMITS.perDay).first() !== null;
}

async function review(request, env, url) {
  if (!await signedIn(request, env)) return send(pages.message("Review", "Only Jordan can open this page."), 403);

  if (request.method === "POST") {
    if (request.headers.get("origin") !== url.origin) return send("Not allowed", 403);
    const form = await request.formData();
    const status = form.get("status");
    const id = Number(form.get("id"));
    if (!["approved", "declined"].includes(status) || !Number.isInteger(id)) return send("Not allowed", 400);
    await env.DB.prepare(
      `UPDATE drawings SET status = ?1, decided_at = ?2,
         owner = CASE WHEN ?1 = 'approved' THEN NULL ELSE owner END WHERE id = ?3`)
      .bind(status, new Date().toISOString(), id).run();
    return new Response(null, { status: 303, headers: { location: "/review" } });
  }

  const latest = (status, order, limit) => env.DB.prepare(
    `SELECT ${FIELDS} FROM drawings WHERE status = ? ORDER BY ${order} LIMIT ${limit}`).bind(status);
  const [pending, approved, declined, count] = await env.DB.batch([
    latest("pending", "submitted_at", 60),
    latest("approved", "coalesce(decided_at, submitted_at) DESC", 60),
    latest("declined", "decided_at DESC", 60),
    env.DB.prepare("SELECT count(*) AS n FROM drawings WHERE status = 'pending'"),
  ]);
  return send(pages.review({
    pending: pending.results, approved: approved.results, declined: declined.results,
    waiting: count.results[0].n,
  }));
}
