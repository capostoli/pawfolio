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
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  };
  return { fetch: fetchImpl, calls };
}

export const cfg = { clientId: "123", clientSecret: "shh-secret", redirectUri: "https://pawfolio.example/integrations/instagram/callback" };
