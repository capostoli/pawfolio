# Roadmap and handoff

State on 2026-12-15, after iteration 96. Every item in "Done" has tests; `npm run check` and CI pass.

## Done

- Two kinds of profile (human, pet) with guardians, co-guardians, ownership transfer, memorials, birthdays.
- Derived pet friendships: guardians are friends, housemates, or playdate. A block from any guardian cancels it.
- Posts about pets, visibility, likes and comments as a pet, mentions, hashtags, feeds, search, notifications.
- HTTP API (OpenAPI at `/openapi.json`), sessions, rate limits, uploads, data export, reports, backups, Docker.
- Instagram: connect a pet's own account, token refresh, import, cross-post (one photo or video), webhooks.
- Web client: feed, composer, profiles, pet friends with reasons, inbox, search, settings, Instagram connect.

## Open points (need a decision or a real account)

1. **Instagram limits and host.** Meta's docs state both 100 and 50 API posts per 24 hours; the code enforces 50.
   The `media_publish` reference shows `graph.facebook.com`, the Instagram Login guide `graph.instagram.com` (used here).
   Confirm both with a real business account before launch. See [docs/INSTAGRAM.md](docs/INSTAGRAM.md).
2. **Meta App Review** is needed before people outside the app's testers can connect Instagram.
3. **Session storage:** bearer tokens in `localStorage` (see [SECURITY.md](SECURITY.md)). Moving to httpOnly cookies is the next security step.
4. **Email:** no verification or password reset. Pick an email provider.
5. **Moderation UI:** reports are stored and ranked; no screen for moderators yet.

## Suggested next work, in order

1. Carousel cross-posts to Instagram (Meta supports carousel containers; Pawfolio sends one item today).
2. Image resizing and thumbnails (today the original upload is served).
3. Moderator screen on top of `moderationQueue()`.
4. Postgres adapter when one SQLite file is no longer enough (the SQL is standard apart from `VACUUM INTO` and `group_concat`).
5. Push notifications for the inbox.

## Deviations from the original request

- The request said "Instagram for people's dogs". The model accepts **any species** (Cornelius is a lizard in the
  request itself), with aliases so "puppy" and "dog" count as one species.
- The request said pets of friends are "automatically friends". Pawfolio adds two more reasons pets become friends
  (shared home, accepted playdate) and one reason they stop (a block). The founding rule works exactly as stated.
- Instagram integration was described as "in the future". Pawfolio ships it now, behind configuration: with no
  Instagram settings the routes answer 503 and the web client hides the feature.
