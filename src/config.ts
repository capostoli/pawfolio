import { SecretBox } from "./secretbox.ts";
import { InstagramClient } from "./integrations/instagram/client.ts";
import type { InstagramWiring } from "./http/routes/instagram.ts";

export interface Config {
  port: number;
  host: string;
  dbPath: string;
  uploadDir: string;
  allowedOrigins: string[];
  publicUrl: string;
  hsts: boolean;
  instagram: InstagramWiring | undefined;
}

type Env = Record<string, string | undefined>;

/**
 * Reads settings from the environment. Instagram turns on only when all of its
 * settings are present; a partial setup is an error, not a silent "off".
 */
export function loadConfig(env: Env = process.env): Config {
  const publicUrl = (env.PAWFOLIO_PUBLIC_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
  const igKeys = ["INSTAGRAM_CLIENT_ID", "INSTAGRAM_CLIENT_SECRET", "INSTAGRAM_WEBHOOK_VERIFY_TOKEN", "PAWFOLIO_SECRET_KEY"];
  const present = igKeys.filter((k) => env[k]);
  if (present.length > 0 && present.length < igKeys.length) {
    throw new Error(`Instagram setup is incomplete. Missing: ${igKeys.filter((k) => !env[k]).join(", ")}`);
  }
  const instagram =
    present.length === igKeys.length
      ? {
          client: new InstagramClient({
            clientId: env.INSTAGRAM_CLIENT_ID!,
            clientSecret: env.INSTAGRAM_CLIENT_SECRET!,
            redirectUri: env.INSTAGRAM_REDIRECT_URI ?? `${publicUrl}/instagram-callback.html`,
          }),
          box: new SecretBox(env.PAWFOLIO_SECRET_KEY!),
          publicBaseUrl: publicUrl,
          webhookVerifyToken: env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN!,
        }
      : undefined;
  return {
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? "127.0.0.1",
    dbPath: env.PAWFOLIO_DB ?? "data/pawfolio.db",
    uploadDir: env.PAWFOLIO_UPLOADS ?? "uploads",
    allowedOrigins: (env.PAWFOLIO_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    publicUrl,
    hsts: publicUrl.startsWith("https://"),
    instagram,
  };
}
