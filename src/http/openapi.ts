import type { Router } from "./router.ts";

/** A minimal OpenAPI 3.1 document built from the live route table, so it cannot drift. */
export function openApi(router: Router, version: string) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of router.routes) {
    const p = r.path.replace(/:([a-zA-Z_]+)/g, "{$1}");
    const params = [...r.path.matchAll(/:([a-zA-Z_]+)/g)].map((m) => ({
      name: m[1],
      in: "path",
      required: true,
      schema: { type: "string" },
    }));
    paths[p] ??= {};
    paths[p][r.method.toLowerCase()] = {
      operationId: `${r.method.toLowerCase()}${p.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""))}`,
      parameters: params,
      responses: { default: { description: "JSON. Errors: {error: {code, message}}" } },
    };
  }
  return {
    openapi: "3.1.0",
    info: { title: "Pawfolio API", version },
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer" } } },
    security: [{ bearer: [] }, {}],
    paths,
  };
}
