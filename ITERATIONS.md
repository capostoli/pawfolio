# Build log

One iteration = one commit = one push. Every commit must pass `npm test`.
Each line says what changed. The plan for the next iterations is at the bottom.

## Done

- 001 Domain core: accounts, human and pet profiles, guardianships, friendships, derived pet friendships, 9 tests.
- 002 Repo hygiene: LF line endings, .gitignore, MIT LICENSE
- 003 CI: GitHub Actions runs npm test on Node 22 for every push and PR
- 004 Typecheck: strict tsc (no emit) in npm run check and in CI
- 005 Clock module: every timestamp goes through src/clock.ts so tests can fix time
- 006 Seed: npm run seed builds Dave, Buck, Chris and Cornelius in a SQLite file
- 007 Validation module: trimmed names, length limits, email format, normalized species
- 008 Co-guardians and ownership transfer; a co-guardian's friends also befriend the pet
- 009 Friend requests: list incoming and outgoing, decline
- 010 Blocking: ends friendship and requests; any guardian's block cancels the derived pet friendship
- 011 Mutual friends and friend-of-friend suggestions that skip pending and blocked people
- 012 Playdates: explicit pet-to-pet links for pets whose humans are not friends
- 013 Explain pet friendships in words: which humans are friends, shared home, playdate
- 014 Pet birthdays: schema columns, date validation, age in years and months, leap-day rule
- 015 Profile editing: self for humans, any guardian for pets; bio, breed, birthday
- 016 Memorial profiles: owner marks a pet as remembered; profile and friendships stay
- 017 Follows: one-way follows of human or pet profiles, counts, block cleanup
- 018 Posts: humans post photos and videos for their pets, with visibility and alt text
- 019 Post visibility: public, friends, private; guardians always see; blocks hide; hidden = not found
- 020 Likes: a human likes as themself or as one of their pets; respects visibility
- 021 Comments: as a human or as a pet; author, pet guardian or post author may delete
- 022 Feeds: home (friends + follows), pet and author feeds with keyset cursors
- 023 Edit and delete posts: author edits; author or pet owner deletes; comments cascade
- 024 Text parsing: #hashtags and @mentions (unicode, no false hits in URLs or emails)
- 025 Hashtag index, hashtag feed and trending public hashtags
- 026 Profile search: handle and name, rank by exact/prefix, kind and species filters, hides blocked
- 027 Notifications: inbox, unread count, friend request/accept, and 'your pets are now friends'
- 028 Like and comment notifications to the author and the tagged pets' guardians, no self-notify
- 029 Mention notifications in captions and comments; only people who can see the post are told
- 030 Birthday job: tells guardians and pet friends' guardians, once per day, skips memorials
- 031 Playdate notifications: request to the other pet's guardians, acceptance back to the requester
- 032 Account deletion: cascades content, deletes solo pets, hands shared pets to a co-guardian
- 033 Handle renames: old handles redirect and stay reserved for 30 days
- 034 Species catalog: aliases (puppy, gecko, bunny) map to one species for pets and search
- 035 Profile view: one call with age, counts, family, relationship and why our pets are friends
- 036 Passwords: scrypt with per-hash parameters, constant-time verify, rehash detection
- 037 Sessions: register, login, hashed bearer tokens, 30-day expiry, logout, password change; scrypt N=2^17
- 038 Login throttling: 5 failures per email in 15 minutes returns 429
- 039 Docs: architecture covers blocks, visibility, acting as a pet, notifications, sessions
- 040 HTTP core: zero-dependency router, JSON bodies with size limit, error mapping, health endpoint
- 041 HTTP auth: register, login, logout, logout everywhere, change password, /me, delete account
- 042 HTTP profiles and pets: profile page, edit, rename, create pet, guardians, transfer, memorial
- 043 HTTP social graph: friend requests, pet friends with reasons, suggestions, follows, blocks, playdates
- 044 HTTP content: posts, likes and comments as a pet, home/pet/author/hashtag feeds, trending
- 045 HTTP notifications inbox (unread, mark read) and profile search
- 046 Server entry: npm start, WAL mode, hourly birthday job, graceful shutdown
- 047 Rate limiting: token buckets per IP, separate read and write budgets, 429 with retry-after
- 048 CORS: allow-list of origins (PAWFOLIO_ORIGINS), preflight handling
- 049 Request log: one JSON line per request with method, path, status, duration; no queries or tokens
- 050 OpenAPI 3.1 document at /openapi.json, generated from the route table
- 051 Media uploads: raw-body upload, magic-byte type check, 15 MB cap, safe file names, immutable serving
- 052 API docs: error table, curl walk-through of the founding story, routes by area
- 053 SecretBox: AES-256-GCM for tokens at rest, ready for Instagram access tokens
- 054 Instagram client, OAuth half: authorize URL, code exchange, long-lived token, refresh, me; fake transport in tests
- 055 Instagram client, media half: paged media list, container create/status, publish
- 056 Instagram connect: link a pet's own Instagram, single-use state bound to the human, encrypted 60-day token
- 057 Instagram token refresh job: renews tokens within 10 days of expiry, one reconnect notice when revoked
- 058 Instagram import: copies a pet's posts and carousels into local storage, once each, original times, no mention spam
- 059 Instagram cross-post: publish a post to the pet's own Instagram, video processing wait, outcome stored
- 060 Instagram webhooks: subscription handshake, X-Hub-Signature-256 check, store-then-process event queue
- 061 HTTP Instagram: connect, finish, status, disconnect, import, cross-post, webhooks; 503 when not configured
- 062 Config from environment, .env.example, Instagram wiring in npm start, daily token refresh
- 063 Instagram docs: features, the Meta facts the code depends on with sources, open points, setup, flow
- 064 Instagram daily publish cap: 50 per pet account per 24 hours (the lower of Meta's two stated limits)
- 065 Profile pages show the linked Instagram account as a link
- 066 Static web serving: strict CSP, no-frame, path traversal blocked
- 067 Web client shell: hash router, safe DOM helpers (no innerHTML), sign in, join, landing page, styles
- 068 Web feed: composer (pick pets, upload, alt text, visibility), post cards, like and comment as a pet, paging
- 069 Web profiles: human and pet pages, age, family, pet friends with reasons, friend/follow buttons, add-pet form
- 070 Demo seed: passwords, bios, birthdays, posts with generated PNG pictures, a like and comment from Cornelius
- 071 Fix: the hidden attribute now wins over button and block display rules (pager button, comment panel)
- 072 Web edit profile: name, handle, bio, breed, birthday; co-guardians; memorial switch for owners
- 073 Web search (live, pets or people) with trending tags, and hashtag pages
- 074 Web inbox: readable notification lines, accept or decline friend requests, unread badge in the top bar
- 075 Web Instagram: connect button, callback page, import and unlink on the edit page
- 076 Web client checks: every file parses, every import resolves to a real export, no innerHTML anywhere
- 077 Web feed: 'People you may know' card from friend-of-friend suggestions
- 078 Fix stale clients after deploy: static files use ETag revalidation (no-cache + 304) instead of a 5-minute cache
- 079 Fix inbox wording: a mention of your pet no longer reads as a mention of you
- 080 Fix text encoding: remove BOMs, repair double-encoded separators, add an encoding guard test; phone layout for the top bar
- 081 Fix phone layout: post photos run edge to edge in their card again
- 082 Liked state: API returns which of me and my pets liked a post; web like button toggles and shows it
- 083 Docker: small Node 22 image, non-root, /data volume, health check; CI builds it and checks /health
- 084 Signed-in devices: list sessions and sign one out, with ids that cannot be used as tokens
- 085 Data export: GET /me/export gives a person all their data, including actions taken as their pets
- 086 Reports: report a post (spam, harassment, animal harm...), it leaves your feeds, moderation queue puts animal harm first
- 087 Web settings: signed-in devices, change password, download my data, delete account with handle confirmation
- 088 Web report menu on other people's posts; the post is hidden for the reporter at once
- 089 Playdates in the web client: ask from a pet's page, accept from the inbox; API lists incoming requests
- 090 Request ids: x-request-id on every response, in the log line, and in 500 error bodies
- 091 Home feed includes posts about my pets' playdate friends, still behind visibility rules
- 092 Playdate button only offers my pets that are not already friends with the pet; profile view lists them
- 093 Backups: npm run backup takes a consistent VACUUM INTO copy while the server runs
- 094 Security headers on every response (frame deny, referrer policy); HSTS when the public URL is https
- 095 SECURITY.md: how each risk is handled, with file references, and the known gaps
- 096 ROADMAP.md: what is done, open points, next work in order, and deviations from the original request
- 097 (Error: this commit holds only the log line. The README change failed to save and landed in 098.)
- 098 README: CI badge, the Dave and Chris example, feature list, run and Docker steps, document index (the change 097 missed)
- 099 Architecture: data model table for all 17 migrations; final browser walkthrough (join, add pet, playdate across two accounts, settings) passed

## Planned

Foundation: .gitignore + LICENSE, CI on GitHub Actions, typecheck with tsc, seed script (Dave, Buck, Chris, Cornelius),
pagination helper, input validation module, clock injection for tests.

People and pets: co-guardians, transfer ownership, pet birthday and age, species list, avatars, profile edit,
pet memorial state, delete account cascade, handle rename with history.

Social graph: list pending requests (in and out), decline, block (and its effect on pet friendships), mutual friends,
friend suggestions (friends of friends), explicit pet playdate links, pet friend reason text, follows for public profiles.

Content: posts authored by a human about one or more pets, media metadata, captions with #hashtags and @mentions,
likes, comments, pet "pawprints" reaction, visibility (public, friends, private), edit and delete, feed (friends + follows),
pet feed, hashtag search, profile search.

API: node:http router, JSON errors, sessions with scrypt passwords, bearer tokens, auth middleware, rate limit,
CORS, request logging, health endpoint, OpenAPI document, every service exposed.

Notifications: friend request, accept, like, comment, mention, pet birthday.

Instagram: integration port, OAuth URL builder, token exchange, media import, cross-post, webhook signature check,
link a pet profile to its own Instagram account, import job state.

Web client: static pages for sign in, feed, profile (human and pet), pet friends with reasons, post composer.
