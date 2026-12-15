import type { TestServer } from "./http.ts";

/** Registers a human over HTTP and returns their bearer token. */
export async function user(s: TestServer, handle: string): Promise<string> {
  const r = await s.call("POST", "/auth/register", {
    email: `${handle}@example.com`,
    handle,
    displayName: handle[0].toUpperCase() + handle.slice(1),
    password: "correct-horse-battery",
  });
  if (r.status !== 201) throw new Error(`register ${handle}: ${JSON.stringify(r.json)}`);
  return r.json.token as string;
}

export async function pet(s: TestServer, token: string, handle: string, species: string): Promise<void> {
  const r = await s.call("POST", "/pets", { handle, displayName: handle[0].toUpperCase() + handle.slice(1), species }, token);
  if (r.status !== 201) throw new Error(`pet ${handle}: ${JSON.stringify(r.json)}`);
}
