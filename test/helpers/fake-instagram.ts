import type { Fetch } from "../../src/integrations/instagram/client.ts";

export interface Call {
  method: string;
  url: URL;
  body: string;
}

/**
 * A stand-in for Instagram's servers, keyed by host + path. Each handler gets
 * the parsed request and returns [status, json]. Unknown routes fail loudly.
 */
export function fakeInstagram(routes: Record<string, (c: Call) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetchImpl: Fetch = async (url, init) => {
    const u = new URL(url);
    const body = init?.body instanceof URLSearchParams ? init.body.toString() : typeof init?.body === "string" ? init.body : "";
    const call = { method: init?.method ?? "GET", url: u, body };
    calls.push(call);
    const key = `${call.method} ${u.host}${u.pathname}`;
    const h = routes[key];
    if (!h) throw new Error(`fake instagram: no route for ${key}`);
    const [status, json] = h(call);
    if (Buffer.isBuffer(json)) return new Response(new Uint8Array(json), { status });
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  };
  return { fetch: fetchImpl, calls };
}

export const cfg = { clientId: "123", clientSecret: "shh-secret", redirectUri: "https://pawfolio.example/integrations/instagram/callback" };

/** Instagram's OAuth endpoints for one account, plus any extra routes. */
export function igServer(username = "buck.the.lab", userId = "1784", extra: Record<string, (c: Call) => [number, unknown]> = {}) {
  return fakeInstagram({
    "POST api.instagram.com/oauth/access_token": () => [200, { data: [{ access_token: "short", user_id: userId, permissions: "instagram_business_basic" }] }],
    "GET graph.instagram.com/access_token": () => [200, { access_token: `long-${userId}`, expires_in: 5184000 }],
    "GET graph.instagram.com/me": () => [200, { user_id: userId, username }],
    ...extra,
  });
}

/** Connects `profileId` (acting as `humanId`) through the real connect flow. */
export async function linkInstagram(
  db: import("../../src/db.ts").DB,
  ig: import("../../src/integrations/instagram/client.ts").InstagramClient,
  box: import("../../src/secretbox.ts").SecretBox,
  humanId: string,
  profileId: string,
) {
  const { startConnect, finishConnect } = await import("../../src/integrations/instagram/connect.ts");
  const state = new URL(startConnect(db, ig, humanId, profileId)).searchParams.get("state")!;
  return finishConnect(db, ig, box, humanId, state, "code");
}
