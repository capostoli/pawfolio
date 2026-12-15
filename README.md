# Pawfolio

A social network for pets and their humans. Think Instagram, where Buck the labrador has his own profile next to Dave's.

- Every person has a **human profile**. Every pet has a **pet profile**.
- Humans become friends with a request and an accept.
- **Pets become friends automatically** when their humans are friends. Dave and Chris are friends, so Buck (Dave's labrador) and Cornelius (Chris's lizard) are friends.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and [ITERATIONS.md](ITERATIONS.md) for the build log.

## Run

Needs Node 22.18 or later. No runtime dependencies.

```sh
npm install      # dev tools only (TypeScript for the typecheck)
npm run check    # typecheck + tests
npm run seed     # data/pawfolio.db with Dave, Buck, Chris and Cornelius
npm start        # http://127.0.0.1:3000
```

API reference and a curl walk-through: [docs/API.md](docs/API.md).

## License

MIT

## Docker

```sh
docker build -t pawfolio .
docker run -p 3000:3000 -v pawfolio-data:/data pawfolio
```

The database and uploads live in the `/data` volume.
