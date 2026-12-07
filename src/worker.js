const CHANNELS_KEY = "channels:v1";
const PLAYLISTS_KEY = "playlists:v1";

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin || "*",
    "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS",
    "access-control-allow-headers": "content-type,authorization",
    "vary": "Origin"
  };
}
function withCors(response, origin) {
  const headers = new Headers(response.headers);
  for (const [k,v] of Object.entries(corsHeaders(origin))) headers.set(k,v);
  return new Response(response.body, { status: response.status, headers });
}
async function readArray(kv, key) {
  return (await kv.get(key, "json")) || [];
}
function authorized(request, env) {
  const expected = env.ADMIN_TOKEN;
  const supplied = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  return Boolean(expected && supplied && supplied === expected);
}
function safeChannel(input) {
  const c = input && typeof input === "object" ? input : {};
  const name = String(c.name || "").trim().slice(0,120);
  const url = String(c.url || "").trim();
  if (!name) throw new Error("Channel name is required.");
  if (url && !/^https?:\/\//i.test(url)) throw new Error("Stream URL must start with http:// or https://.");
  return {
    id: String(c.id || crypto.randomUUID()),
    name,
    category: String(c.category || "General").trim().slice(0,60),
    language: String(c.language || "Unknown").trim().slice(0,40),
    quality: String(c.quality || "Auto").trim().slice(0,30),
    logo: String(c.logo || "").trim().slice(0,500),
    url,
    type: String(c.type || "HLS").trim().slice(0,20).toUpperCase(),
    enabled: c.enabled !== false,
    updatedAt: new Date().toISOString()
  };
}
async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });

  if (path === "/api/health" && request.method === "GET") {
    return json({ ok: true, app: "SDTV LIVE Extractor Studio", storage: "Cloudflare KV JSON" });
  }
  if (path === "/api/channels" && request.method === "GET") {
    const channels = await readArray(env.DATA, CHANNELS_KEY);
    return json({ channels, count: channels.length });
  }
  if (path === "/api/playlists" && request.method === "GET") {
    const playlists = await readArray(env.DATA, PLAYLISTS_KEY);
    return json({ playlists, count: playlists.length });
  }

  if (path.startsWith("/api/")) {
    if (!authorized(request, env)) return json({ error: "Admin authentication required." }, 401);
  }

  if (path === "/api/channels" && request.method === "POST") {
    try {
      const body = await request.json();
      const incoming = Array.isArray(body) ? body : [body];
      const current = await readArray(env.DATA, CHANNELS_KEY);
      const map = new Map(current.map(c => [c.id, c]));
      for (const item of incoming) {
        const c = safeChannel(item);
        map.set(c.id, c);
      }
      const next = [...map.values()];
      await env.DATA.put(CHANNELS_KEY, JSON.stringify(next));
      return json({ ok: true, count: next.length, channels: next });
    } catch (e) { return json({ error: e.message || "Invalid channel data." }, 400); }
  }
  if (path.startsWith("/api/channels/") && request.method === "DELETE") {
    const id = decodeURIComponent(path.split("/").pop());
    const current = await readArray(env.DATA, CHANNELS_KEY);
    const next = current.filter(c => c.id !== id);
    await env.DATA.put(CHANNELS_KEY, JSON.stringify(next));
    return json({ ok: true, count: next.length });
  }
  if (path === "/api/channels" && request.method === "DELETE") {
    await env.DATA.put(CHANNELS_KEY, "[]");
    return json({ ok: true, count: 0 });
  }
  if (path === "/api/playlists" && request.method === "POST") {
    try {
      const body = await request.json();
      const p = {
        id: String(body.id || crypto.randomUUID()),
        name: String(body.name || "My Playlist").trim().slice(0,100),
        description: String(body.description || "").slice(0,250),
        channelIds: Array.isArray(body.channelIds) ? body.channelIds.map(String) : [],
        updatedAt: new Date().toISOString()
      };
      const list = await readArray(env.DATA, PLAYLISTS_KEY);
      const next = [...list.filter(x => x.id !== p.id), p];
      await env.DATA.put(PLAYLISTS_KEY, JSON.stringify(next));
      return json({ ok: true, playlists: next });
    } catch (e) { return json({ error: e.message }, 400); }
  }
  if (path.startsWith("/api/playlists/") && request.method === "DELETE") {
    const id = decodeURIComponent(path.split("/").pop());
    const list = await readArray(env.DATA, PLAYLISTS_KEY);
    const next = list.filter(p => p.id !== id);
    await env.DATA.put(PLAYLISTS_KEY, JSON.stringify(next));
    return json({ ok: true, playlists: next });
  }
  if (path === "/api/export" && request.method === "GET") {
    const channels = await readArray(env.DATA, CHANNELS_KEY);
    const playlists = await readArray(env.DATA, PLAYLISTS_KEY);
    return json({ version: 1, exportedAt: new Date().toISOString(), channels, playlists });
  }
  if (path === "/api/import" && request.method === "POST") {
    try {
      const body = await request.json();
      if (!Array.isArray(body.channels)) throw new Error("JSON must contain a channels array.");
      const channels = body.channels.map(safeChannel);
      const playlists = Array.isArray(body.playlists) ? body.playlists : [];
      await env.DATA.put(CHANNELS_KEY, JSON.stringify(channels));
      await env.DATA.put(PLAYLISTS_KEY, JSON.stringify(playlists));
      return json({ ok: true, channels: channels.length, playlists: playlists.length });
    } catch (e) { return json({ error: e.message || "Import failed." }, 400); }
  }
  return json({ error: "API route not found." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return withCors(await handleApi(request, env), request.headers.get("origin"));
    }
    return env.ASSETS.fetch(request);
  }
};
