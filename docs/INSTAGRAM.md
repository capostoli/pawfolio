# Instagram integration

Goal: a pet's Pawfolio profile links to **that pet's own Instagram account** (many pets already have one),
not to the human's. Buck's profile links to `@buck.the.lab`; Dave's own Instagram stays separate.

## What works

| Feature | Code | Notes |
|---|---|---|
| Connect | `src/integrations/instagram/connect.ts` | OAuth with a single-use `state` that is bound to the signed-in human and expires in 10 minutes. |
| Token storage | `src/secretbox.ts` | Long-lived token (60 days), AES-256-GCM encrypted with `PAWFOLIO_SECRET_KEY`. |
| Token refresh | `src/jobs/instagram-tokens.ts` | Runs hourly with the server. Refreshes tokens that expire within 10 days. If Instagram refuses, the guardians get one "reconnect" notification. |
| Import | `src/integrations/instagram/importer.ts` | Copies the pet's posts and carousels into Pawfolio storage (Instagram CDN links expire). Each Instagram media id is imported once. Original post times are kept. Old captions do not send mention notifications. |
| Cross-post | `src/integrations/instagram/publisher.ts` | Publishes a Pawfolio post to the pet's Instagram: create a container, wait for video processing, publish. The result is kept in `cross_posts`. |
| Webhooks | `src/integrations/instagram/webhooks.ts` | Subscription handshake and `X-Hub-Signature-256` check. Events are stored, then processed later. |

All Instagram calls go through `InstagramClient`, which takes a `fetch` function. The tests replace it with a fake
Instagram server (`test/helpers/fake-instagram.ts`), so the suite never calls Meta.

## Meta facts this code depends on

From Meta's documentation, checked 2026-12-15:

- Login is "Instagram API with Instagram Login". The authorize URL is `https://www.instagram.com/oauth/authorize`,
  and the code is exchanged at `https://api.instagram.com/oauth/access_token`.
  ([Business Login for Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login))
- A long-lived token lasts 60 days (`GET graph.instagram.com/access_token?grant_type=ig_exchange_token`) and is refreshed
  with `refresh_access_token` (`grant_type=ig_refresh_token`).
- Publishing needs `instagram_business_basic` and `instagram_business_content_publish`, and is two calls:
  `POST /<IG_ID>/media` (container), then `POST /<IG_ID>/media_publish` with `creation_id`.
  The file must be on a public server when Instagram fetches it.
  ([Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/))
- Only professional (business or creator) Instagram accounts can use this API.

**Open points to check before launch:**

1. Meta's content-publishing page gives two different daily publishing limits (100 and 50 posts per 24 hours).
   Pawfolio enforces the lower one (50 per pet account per 24 hours) until a real account shows which applies.
2. The `media_publish` reference page shows host `graph.facebook.com`; the Instagram Login guide uses `graph.instagram.com`.
   This code uses `graph.instagram.com`. Confirm with a real test account.
3. App Review: Meta must approve the permissions before people outside the app's test users can connect.

## Set up

1. Create a Meta app with the Instagram product and "Instagram API with Instagram Login".
2. Add the redirect URI `https://<your host>/instagram-callback.html`.
3. Fill in `INSTAGRAM_CLIENT_ID`, `INSTAGRAM_CLIENT_SECRET`, `INSTAGRAM_WEBHOOK_VERIFY_TOKEN` and `PAWFOLIO_SECRET_KEY` (see `.env.example`).
4. Set the webhook callback to `https://<your host>/webhooks/instagram`.

## Flow

```
Dave (web)                  Pawfolio API                      Instagram
POST /profiles/buck/instagram/connect  ->  state saved, URL  ->  user signs in as @buck.the.lab
instagram-callback.html?code&state     ->  POST /integrations/instagram/finish
                                           code -> short token -> 60-day token -> /me
                                           external_accounts row (token encrypted)
POST /profiles/buck/instagram/import   ->  /me/media pages, files copied, posts created
POST /posts/:id/instagram              ->  /media, (status), /media_publish
```
