# Pawfolio architecture

Pawfolio is a social network where pets have their own profiles next to their humans.

## Core idea: two kinds of profile, one graph

| Concept | What it is | Example |
|---|---|---|
| Account | A login. One person. Holds credentials. | Dave's email and password |
| Profile (kind `human`) | The public identity of an account. Exactly one per account. | `@dave` |
| Profile (kind `pet`) | A pet's public identity. Has no login. | `@buck` (labrador) |
| Guardianship | Links a pet to one or more human profiles that manage it. | Dave is Buck's `owner` |
| Friendship | A mutual link between two **human** profiles (request, then accept). | Dave and Chris |
| Pet friendship | **Derived**, never stored. | Buck and Cornelius |

### The pet friendship rule

Two pets are friends when at least one of these is true:

1. **Guardians are friends.** A guardian of pet A has an accepted friendship with a guardian of pet B.
   Dave is friends with Chris, so Buck (Dave's) and Cornelius (Chris's) are friends.
2. **Housemates.** Pets A and B share a guardian. Two of Dave's pets are friends.
3. **Playdate.** A guardian of one pet asked, a guardian of the other pet accepted.

A **block** between any guardian of pet A and any guardian of pet B cancels the friendship, whatever the reason. Safety wins over the graph.

The rule is computed with a query at read time. It is not copied into a table.
Result: when Dave and Chris stop being friends, Buck and Cornelius stop being friends in the same
transaction, and no background job can leave stale rows.

Each pet friendship comes with a `reasons` list, so the UI can say "Friends because Dave and Chris are friends".

## Data model

17 versioned migrations in `src/migrations.ts`. Main tables:

| Table | Holds | Notes |
|---|---|---|
| `accounts` | Email, password hash | One per person |
| `profiles` | Humans and pets | `kind` = human or pet; a CHECK keeps humans tied to an account and pets to a species |
| `guardianships` | Pet to human links | `owner` or `co_guardian` |
| `friendships` | Human to human | `pending` or `accepted`; one row per pair (unique index on min/max) |
| `playdates` | Pet to pet | Explicit pet friendships |
| `blocks`, `follows` | Safety and one-way follows | |
| `posts`, `post_pets`, `post_media`, `post_hashtags` | Content | Every post tags at least one pet |
| `likes`, `comments` | Reactions | `profile_id` (who it shows as) and `acted_by` (the human) |
| `notifications` | Inbox | One row per recipient |
| `sessions`, `login_failures` | Auth | Token hashes only |
| `external_accounts`, `oauth_states`, `imported_media`, `cross_posts`, `webhook_events` | Instagram | Tokens encrypted |
| `reports` | Moderation | |
| `handle_history` | Old handles | Redirect for 30 days |

There is deliberately **no pet friendship table**. See "The pet friendship rule" above.

## Layers

```
web/            static client (no build step)
src/http/       node:http router, JSON API, auth middleware
src/services/   domain rules (pure functions that take a db handle)
src/db.ts       SQLite (node:sqlite), versioned migrations
src/integrations/  ports for outside platforms (Instagram first)
test/           node:test suites
```

Runtime: Node 22.18 or later. TypeScript runs directly through Node type stripping, so there is no build step.
Storage: SQLite through the built-in `node:sqlite`. The schema is plain SQL, so a move to Postgres is a driver change.

## Posts and who sees them

A post is written by a human and tags one or more of that human's pets. Every post has at least one pet and one photo or video.

| Visibility | Who sees it |
|---|---|
| `public` | Everyone, signed-out visitors too. Not people the author blocked. |
| `friends` (default) | The author, guardians of the tagged pets, the author's friends. |
| `private` | The author and guardians of the tagged pets. |

A hidden post returns `not_found`, never `forbidden`, so its existence does not leak.
The same SQL predicate (`VISIBLE_SQL`) guards single reads, every feed, likes, comments and mention notifications.

## Acting as a pet

A human can like or comment **as one of their pets**. The row stores the pet (`profile_id`) and the human (`acted_by`).
Chris can make Cornelius like Buck's photo; Dave sees "Cornelius liked your post".

## Notifications

Pet events go to every guardian of the pet. Nobody is notified about their own action or by someone they blocked.
Types: friend request and accept, "your pets are now friends", like, comment, mention, playdate request, birthday.

## Accounts and sessions

- Passwords: scrypt (N=2^17, r=8, p=1), parameters stored in each hash and upgraded at sign-in.
- Sessions: 32 random bytes, sent as a bearer token. Only a SHA-256 of the token is stored. 30-day expiry.
- Login throttling: 5 failures per email in 15 minutes gives HTTP 429.
- Deleting an account deletes pets that have no other guardian; a shared pet passes to its oldest co-guardian.

## Instagram

See [INSTAGRAM.md](INSTAGRAM.md). The domain keeps `external_accounts` rows that link a profile to an outside account,
so a pet profile can connect to its own Instagram account, separate from its human.
