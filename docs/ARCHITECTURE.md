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
3. **Playdate link.** The guardians made an explicit pet-to-pet link (later iteration).

The rule is computed with a query at read time. It is not copied into a table.
Result: when Dave and Chris stop being friends, Buck and Cornelius stop being friends in the same
transaction, and no background job can leave stale rows.

Each pet friendship comes with a `reasons` list, so the UI can say "Friends because Dave and Chris are friends".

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

## Instagram (future)

See [INSTAGRAM.md](INSTAGRAM.md). The domain keeps `external_accounts` rows that link a profile to an outside account,
so a pet profile can connect to its own Instagram account, separate from its human.
