import { DomainError } from "../../errors.ts";

/**
 * Instagram API with Instagram Login (professional accounts).
 * Docs: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login
 *       https://developers.facebook.com/docs/instagram-platform/content-publishing/
 * The consumer-account Basic Display API is gone, so a pet's Instagram must be a
 * business or creator account. Many pet accounts already are.
 */
export const AUTHORIZE_URL = "https://www.instagram.com/oauth/authorize";
export const TOKEN_URL = "https://api.instagram.com/oauth/access_token";
export const GRAPH = "https://graph.instagram.com";
export const SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface InstagramConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  graphVersion?: string;
}

export interface ShortToken {
  accessToken: string;
  userId: string;
  permissions: string[];
}

export interface LongToken {
  accessToken: string;
  expiresIn: number;
}

export interface IgUser {
  id: string;
  username: string;
}

export interface IgMedia {
  id: string;
  caption?: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url?: string;
  permalink?: string;
  timestamp: string;
  children?: { data: { id: string; media_type: string; media_url?: string }[] };
}

export class InstagramError extends DomainError {
  upstreamStatus: number;
  constructor(status: number, message: string) {
    super(status === 401 || status === 190 ? "unauthorized" : "invalid", `instagram: ${message}`);
    this.upstreamStatus = status;
  }
}

export class InstagramClient {
  cfg: InstagramConfig;
  fetch: Fetch;

  constructor(cfg: InstagramConfig, fetchImpl: Fetch = fetch) {
    this.cfg = cfg;
    this.fetch = fetchImpl;
  }

  private graph(path: string): string {
    return `${GRAPH}${this.cfg.graphVersion ? `/${this.cfg.graphVersion}` : ""}${path}`;
  }

  /** Where to send the human. `state` ties the callback to the pet being connected. */
  authorizeUrl(state: string): string {
    const u = new URL(AUTHORIZE_URL);
    u.searchParams.set("client_id", this.cfg.clientId);
    u.searchParams.set("redirect_uri", this.cfg.redirectUri);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("scope", SCOPES.join(","));
    u.searchParams.set("state", state);
    return u.toString();
  }

  /** Code from the callback to a short-lived token (about one hour). */
  async exchangeCode(code: string): Promise<ShortToken> {
    const form = new URLSearchParams({
      client_id: this.cfg.clientId,
      client_secret: this.cfg.clientSecret,
      grant_type: "authorization_code",
      redirect_uri: this.cfg.redirectUri,
      code: code.replace(/#_$/, ""),
    });
    const j = await this.json(TOKEN_URL, { method: "POST", body: form });
    const d = (Array.isArray(j.data) ? j.data[0] : j) as { access_token: string; user_id: string | number; permissions?: string | string[] };
    const perms = Array.isArray(d.permissions) ? d.permissions : String(d.permissions ?? "").split(",").filter(Boolean);
    return { accessToken: d.access_token, userId: String(d.user_id), permissions: perms };
  }

  /** Short-lived to long-lived (60 days). */
  async longLived(shortToken: string): Promise<LongToken> {
    const u = new URL(this.graph("/access_token"));
    u.searchParams.set("grant_type", "ig_exchange_token");
    u.searchParams.set("client_secret", this.cfg.clientSecret);
    u.searchParams.set("access_token", shortToken);
    const j = await this.json(u.toString());
    return { accessToken: String(j.access_token), expiresIn: Number(j.expires_in) };
  }

  /** Extends a long-lived token for another 60 days. */
  async refresh(longToken: string): Promise<LongToken> {
    const u = new URL(this.graph("/refresh_access_token"));
    u.searchParams.set("grant_type", "ig_refresh_token");
    u.searchParams.set("access_token", longToken);
    const j = await this.json(u.toString());
    return { accessToken: String(j.access_token), expiresIn: Number(j.expires_in) };
  }

  async me(token: string): Promise<IgUser> {
    const u = new URL(this.graph("/me"));
    u.searchParams.set("fields", "user_id,username");
    u.searchParams.set("access_token", token);
    const j = await this.json(u.toString());
    return { id: String(j.user_id ?? j.id), username: String(j.username) };
  }

  /** One page of the account's media, newest first. */
  async listMedia(token: string, after?: string): Promise<{ items: IgMedia[]; next: string | null }> {
    const u = new URL(this.graph("/me/media"));
    u.searchParams.set("fields", "id,caption,media_type,media_url,permalink,timestamp,children{id,media_type,media_url}");
    u.searchParams.set("limit", "25");
    u.searchParams.set("access_token", token);
    if (after) u.searchParams.set("after", after);
    const j = await this.json(u.toString());
    const next = j.paging?.next ? (j.paging?.cursors?.after ?? null) : null;
    return { items: (j.data ?? []) as IgMedia[], next };
  }

  /**
   * Step 1 of publishing: a container. Instagram downloads the file from
   * `mediaUrl`, so it must be a public https URL at that moment.
   */
  async createContainer(igUserId: string, token: string, opts: { mediaUrl: string; kind: "image" | "video"; caption: string }): Promise<string> {
    const form = new URLSearchParams({ caption: opts.caption, access_token: token });
    if (opts.kind === "image") form.set("image_url", opts.mediaUrl);
    else {
      form.set("video_url", opts.mediaUrl);
      form.set("media_type", "REELS");
    }
    const j = await this.json(this.graph(`/${igUserId}/media`), { method: "POST", body: form });
    return String(j.id);
  }

  /** FINISHED, IN_PROGRESS, ERROR, EXPIRED or PUBLISHED. Videos need time before publishing. */
  async containerStatus(containerId: string, token: string): Promise<string> {
    const u = new URL(this.graph(`/${containerId}`));
    u.searchParams.set("fields", "status_code");
    u.searchParams.set("access_token", token);
    return String((await this.json(u.toString())).status_code);
  }

  /** Step 2: publish the container. Returns the Instagram media id. */
  async publish(igUserId: string, token: string, containerId: string): Promise<string> {
    const form = new URLSearchParams({ creation_id: containerId, access_token: token });
    const j = await this.json(this.graph(`/${igUserId}/media_publish`), { method: "POST", body: form });
    return String(j.id);
  }

  protected async json(url: string, init?: RequestInit): Promise<Record<string, any>> {
    const res = await this.fetch(url, init);
    let body: Record<string, any>;
    try {
      body = (await res.json()) as Record<string, any>;
    } catch {
      throw new InstagramError(res.status, `unexpected response (${res.status})`);
    }
    if (!res.ok || body.error) {
      const e = body.error ?? {};
      throw new InstagramError(e.code ?? res.status, String(e.message ?? body.error_message ?? `HTTP ${res.status}`));
    }
    return body;
  }
}
