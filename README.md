# CardLedger

A personal, self-hosted Pokémon TCG collection tracker focused on **cost-basis and return
tracking** — what you paid, what it's worth now, and how that gap has moved over time, for
individual cards, purchases, and the whole portfolio.

Single-user, self-hosted, personal use.

## Stack

- **Backend:** Java 21, Spring Boot 3.3, Maven, PostgreSQL 16 (Flyway migrations)
- **Frontend:** Vite + React 18 + TypeScript, TanStack Query/Table, Recharts, Tailwind
- **Infra:** docker-compose Postgres for local dev

## Quick start

```bash
cp .env.example .env
docker compose up -d              # Postgres 16

cd backend && ./mvnw spring-boot:run    # http://localhost:8080/api/health
cd frontend && npm install && npm run dev   # http://localhost:5173
```

See [CLAUDE.md](./CLAUDE.md) for the domain model, money rules, and phase plan.
