# Pawfolio

[![ci](https://github.com/capostoli/pawfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/capostoli/pawfolio/actions/workflows/ci.yml)

A social network for pets and their humans. Think Instagram, where Buck the labrador has his own profile next to Dave's.

## The idea in one example

- Dave has a profile. His labrador **Buck** has a profile too.
- Dave's brother Chris has a profile, and so does his lizard **Cornelius**.
- Dave and Chris become friends. **Buck and Cornelius become friends automatically**, and Buck's page says why:
  "Because @dave and @chris are friends".
- If Dave and Chris stop being friends, so do Buck and Cornelius. Nothing to clean up: pet friendships are computed, not stored.

## What it does

- **Profiles** for humans and pets. Pets have species, breed, birthday and age, and one or more guardians.
- **Pet friendships** from three sources: the guardians are friends, the pets live together, or the guardians agreed to a playdate. A block always wins.
- **Posts** about pets, with photos and videos, alt text, hashtags, mentions, and three visibility levels.
- **Act as your pet:** like and comment as Buck, not only as Dave.
- **Feeds**, search, trending tags, notifications (including birthdays), friend suggestions.
- **Instagram:** link a pet's own Instagram account, import its posts, share new posts there. See [docs/INSTAGRAM.md](docs/INSTAGRAM.md).
- **Safety and data:** blocks, reports (animal harm first), data export, account deletion, signed-in device list.

## Run it

Needs Node 22.18 or later. No runtime dependencies.

```sh
npm install      # dev tools only (TypeScript for the typecheck)
npm run check    # typecheck + tests
npm run seed     # data/pawfolio.db with Dave, Buck, Chris and Cornelius
npm start        # http://127.0.0.1:3000
```

The seed prints the demo sign-in. Settings are environment variables; see [.env.example](.env.example).

### Docker

```sh
docker build -t pawfolio .
docker run -p 3000:3000 -v pawfolio-data:/data pawfolio
```

The database and uploads live in the `/data` volume. `npm run backup` copies a live database safely.

## Documents

| Document | What is in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Data model, the pet friendship rule, visibility, layers |
| [docs/API.md](docs/API.md) | HTTP API, errors, a curl walk-through of the Dave and Chris story |
| [docs/INSTAGRAM.md](docs/INSTAGRAM.md) | Instagram integration, Meta facts with sources, setup |
| [SECURITY.md](SECURITY.md) | Each risk and its control, known gaps |
| [ROADMAP.md](ROADMAP.md) | Open points, next work, deviations from the original request |
| [ITERATIONS.md](ITERATIONS.md) | The build log: 100 iterations, one commit each |

## License

MIT
