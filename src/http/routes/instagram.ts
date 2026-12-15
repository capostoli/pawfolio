import { type DB } from "../../db.ts";
import { DomainError } from "../../errors.ts";
import type { SecretBox } from "../../secretbox.ts";
import type { UploadStore } from "../../services/uploads.ts";
import { getProfileByHandle } from "../../services/profiles.ts";
import type { InstagramClient } from "../../integrations/instagram/client.ts";
import { disconnect, finishConnect, linkedAccount, startConnect } from "../../integrations/instagram/connect.ts";
import { importInstagram } from "../../integrations/instagram/importer.ts";
import { crossPost, crossPostStatus } from "../../integrations/instagram/publisher.ts";
import { receiveEvent, verifySubscription } from "../../integrations/instagram/webhooks.ts";
import type { Visibility } from "../../services/posts.ts";
import type { Router } from "../router.ts";
import { body, requireUser } from "./auth.ts";

export interface InstagramWiring {
  client: InstagramClient;
  box: SecretBox;
  publicBaseUrl: string;
  webhookVerifyToken: string;
}

/**
 * Instagram routes. When the server has no Instagram app configured, they
 * answer 503 so the web client can hide the feature.
 */
export function instagramRoutes(r: Router, db: DB, store: UploadStore, wiring: InstagramWiring | undefined): void {
  const need = (): InstagramWiring => {
    if (!wiring) throw new DomainError("unavailable", "Instagram is not set up on this server");
    return wiring;
  };
  const byHandle = (h: string) => getProfileByHandle(db, h);

  r.get("/integrations/instagram", () => ({ enabled: !!wiring }));

  r.post("/profiles/:handle/instagram/connect", (ctx) => ({
    url: startConnect(db, need().client, requireUser(db, ctx), byHandle(ctx.params.handle).id),
  }));
  // The web client's callback page posts the code and state it got from Instagram.
  r.post("/integrations/instagram/finish", async (ctx) => {
    const w = need();
    const b = body(ctx);
    return finishConnect(db, w.client, w.box, requireUser(db, ctx), String(b.state ?? ""), String(b.code ?? ""));
  });
  r.get("/profiles/:handle/instagram", (ctx) => {
    const a = linkedAccount(db, byHandle(ctx.params.handle).id);
    return a ? { linked: true, username: a.username, lastSyncedAt: a.lastSyncedAt } : { linked: false };
  });
  r.delete("/profiles/:handle/instagram", (ctx) => {
    disconnect(db, requireUser(db, ctx), byHandle(ctx.params.handle).id);
  });
  r.post("/profiles/:handle/instagram/import", async (ctx) => {
    const w = need();
    const b = body(ctx);
    return importInstagram(db, w.client, w.box, store, requireUser(db, ctx), byHandle(ctx.params.handle).id, {
      visibility: b.visibility as Visibility | undefined,
    });
  });
  r.post("/posts/:id/instagram", async (ctx) => {
    const w = need();
    const b = body(ctx);
    const petId = typeof b.pet === "string" ? byHandle(b.pet).id : undefined;
    const id = await crossPost(db, w.client, w.box, requireUser(db, ctx), ctx.params.id, { publicBaseUrl: w.publicBaseUrl, petId });
    return { instagramMediaId: id };
  });
  r.get("/posts/:id/instagram", (ctx) => {
    requireUser(db, ctx);
    return crossPostStatus(db, ctx.params.id) ?? { status: "none" };
  });

  r.get("/webhooks/instagram", (ctx) => {
    const challenge = verifySubscription(ctx.query, need().webhookVerifyToken);
    ctx.res.writeHead(200, { "content-type": "text/plain" }).end(challenge);
  });
  r.post("/webhooks/instagram", async (ctx) => {
    const w = need();
    const chunks: Buffer[] = [];
    for await (const c of ctx.req) chunks.push(c as Buffer);
    const sig = ctx.req.headers["x-hub-signature-256"];
    receiveEvent(db, Buffer.concat(chunks), Array.isArray(sig) ? sig[0] : sig, w.client.cfg.clientSecret);
    ctx.res.writeHead(200).end();
  });
}
