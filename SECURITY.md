# Security

Report a vulnerability through a private GitHub security advisory on this repository, not a public issue.

## What Pawfolio protects, and how

| Risk | Control | Where |
|---|---|---|
| Stolen database leaks passwords | scrypt N=2^17, r=8, p=1, per-hash salt, parameters stored per hash | `src/auth/passwords.ts` |
| Stolen database leaks live sessions | Only SHA-256 of each token is stored | `src/auth/sessions.ts` |
| Stolen database leaks Instagram access | Tokens sealed with AES-256-GCM (`PAWFOLIO_SECRET_KEY`) | `src/secretbox.ts` |
| Password guessing | 5 failures per email in 15 minutes gives 429; unknown emails cost the same time | `src/auth/sessions.ts` |
| Request floods | Token buckets per IP, separate read and write budgets | `src/http/ratelimit.ts` |
| A private post leaks | One visibility predicate for reads, feeds, likes, comments, mentions; hidden posts return 404 | `src/services/visibility.ts` |
| A mention leaks a private post | Mention notifications only go to people who can see the post | `src/services/mentions.ts` |
| Harassment | Blocks end friendships, follows, pet friendships, and hide posts both ways | `src/services/blocks.ts` |
| Malicious upload (HTML posing as an image) | Type from magic bytes, never from the client; random file names; `nosniff`; `default-src 'none'` on uploads | `src/services/uploads.ts` |
| XSS in captions and names | The web client builds the DOM from text nodes only; a test fails on `innerHTML`; strict CSP | `web/ui.js`, `test/web-client.test.ts` |
| Clickjacking | `x-frame-options: DENY`, `frame-ancestors 'none'` | `src/http/app.ts`, `src/http/static.ts` |
| Path traversal | Static and upload paths are resolved and checked against their root | `src/http/static.ts` |
| Instagram login CSRF | Single-use OAuth `state`, bound to the signed-in human, 10-minute life | `src/integrations/instagram/connect.ts` |
| Forged webhooks | `X-Hub-Signature-256` HMAC check with constant-time compare | `src/integrations/instagram/webhooks.ts` |
| Tokens in logs | Logs hold method, path (no query), status, time, request id | `src/http/app.ts` |

## Known gaps

- Sessions are bearer tokens in `localStorage`. An XSS bug would expose them. The CSP and the no-`innerHTML` rule reduce that risk; httpOnly cookies with CSRF tokens would remove it.
- The rate limiter is in memory. With more than one server process, use a shared store.
- No email verification and no password reset yet (both need an email provider).
- No moderator UI: reports collect in the `reports` table and `moderationQueue()`.
