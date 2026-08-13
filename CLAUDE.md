# CardLedger

A personal, self-hosted Pokémon TCG collection tracker. Its distinguishing feature is
**cost-basis and return tracking** — not just cataloguing. It answers: what did I pay, what
is it worth now, and how has that gap moved over time — for a card, a purchase, and the whole
portfolio.

Single-user, self-hosted, personal use. No auth beyond a single hardcoded user for v1.
Optimize for **correctness of the money math** and **low-friction data entry** over feature breadth.

## Repo layout

```
/backend           Java 21 + Spring Boot 3.3, Maven
/frontend          Vite + React 18 + TypeScript (strict)
docker-compose.yml Postgres 16 for local dev
.env.example       Config template (copy to .env; never commit .env)
```

## Money rules — non-negotiable

- All money is stored as **BIGINT cents** in the DB and modeled as a `long`/`Money` value
  object in Java. **No `double` or `float` anywhere in the money path.**
- Serialize money to the frontend as **integer cents plus a currency code**. Format only at
  the render layer.
- Percentages (fee rates, returns) use **`BigDecimal`**, never floating point.
- Never average across currencies. Cardmarket prices arrive in EUR and must be converted to
  USD using an FX rate captured on the **same date** (stored in `fx_rate`).
- Lot/ancillary allocation must **never lose or invent a cent**. Distribute remainder cents
  deterministically to the largest line.
- **Gross vs net are distinct.** Every holding, purchase, and portfolio total exposes both
  `grossValue` and `estimatedNetProceeds`. Default headline is gross, net shown alongside.
  Never present one as the other. Default fee model: 13% marketplace fee + $1.00 flat shipping.

## Card identity — the core model

A priceable, ownable thing is the tuple:

```
set + card number + printing/variant + language + condition + grade (or raw)
```

- `card_set` — set metadata.
- `card` — the printed card. Canonical external key is TCGplayer `productId`; also store
  `pokemontcg_id`.
- `card_variant` — `(card_id, printing)` where printing ∈ NORMAL | HOLOFOIL |
  REVERSE_HOLOFOIL | FIRST_EDITION | FIRST_EDITION_HOLOFOIL | UNLIMITED_HOLOFOIL.
  **Pricing attaches to a variant, never to a card.**
- **Condition and grade live on the holding and the price row, not on the variant.**
  A raw NM copy and a PSA 10 of the same variant are two different holdings valued through
  different pricing paths.
  - `condition` ∈ NM | LP | MP | HP | DMG | SEALED
  - `grader` ∈ PSA | BGS | CGC | SGC | ACE | null, `grade` NUMERIC(3,1) nullable

## Valuation rules

- Displayed value is the **mean of available sources**, implemented honestly:
  - Every source normalizes to a `price_point` in **USD cents** before averaging.
  - Only average **like measures**. `PriceKind` ∈ MARKET | LOW_LISTING | SOLD_COMP. The
    headline average uses **MARKET-kind** points only. LOW_LISTING is shown as context, never
    blended into the market average.
  - Store every source's **raw point** AND the computed average as its own row. Never discard
    components — the spread and outliers matter.
  - `source_count` is surfaced in API and UI. One source ⇒ average is that source, count = 1.
  - Drop points older than `staleness_days` (default 7) rather than averaging in stale data.
  - Aggregation lives behind a `ValuationStrategy` interface; `SimpleMeanStrategy` first.
    Median / confidence-weighted mean may come later — do not hardcode the mean into queries.
- **Price history is captured from day one.** The nightly snapshot job is the most important
  thing in this codebase (Phase 2, before any UI). History cannot be backfilled later.
- `portfolio_snapshot` is a nightly rollup computed from `holding` + `disposal` **as of that
  date** — a portfolio chart must reflect what was actually owned then, not today's holdings.

## Data sources (each behind a `PriceSource` interface)

- **pokemontcg.io** — primary catalog + TCGplayer (USD) & Cardmarket (EUR) prices. Free,
  API key in `X-Api-Key` header, 20,000 req/day. The backbone — built first.
- **TCGCSV (tcgcsv.com)** — free daily bulk TCGplayer catalog + prices, no key. Used for the
  full initial catalog load and the nightly bulk price sync. Pokémon is `categoryId: 3`.
- **Manual override** — a first-class source; a trusted price with date + note, with an
  optional `pinned` flag that excludes other sources for that holding.
- **PokemonPriceTracker** — optional, paid, graded + eBay data. Adapter built but gated behind
  a config flag and shipped **disabled**.

Do **not** scrape eBay or TCGplayer (APIs decommissioned/closed). If a source is unreachable:
log it, mark the snapshot FAILED for that source, and continue — a failing source must never
break the nightly job or produce a $0 value.

## Phase plan

Build in discrete, reviewable phases. **Stop after each phase**, summarize what was built and
decisions made, and wait for review before continuing.

- **Phase 0** — Repo scaffold, docker-compose Postgres, Spring Boot app that starts, Vite app
  that builds, health endpoint, `mvn verify` green, this CLAUDE.md. ← current
- **Phase 1** — Flyway migrations for catalog tables; pokemontcg.io + TCGCSV catalog sync;
  `/api/sets`, `/api/cards`. WireMock fixtures.
- **Phase 2** — `price_snapshot`, `fx_rate`, the `PriceSource` interface with pokemontcg.io +
  TCGCSV adapters, FX conversion, the nightly `@Scheduled` job, `/api/admin/sync/*`. Get it
  running against real data so snapshots accumulate immediately.
- **Phase 3** — Purchases, holdings, allocation methods, disposals, CSV import. Heavy unit
  tests on allocation + realized-gain math, including uneven lot splits.
- **Phase 4** — `ValuationStrategy`, valuation rollup job, `portfolio_snapshot`, portfolio +
  history endpoints.
- **Phase 5** — Frontend: generated types, dashboard, holdings grid, add-purchase flow.
- **Phase 6** — Card detail, charts, per-source breakdown, manual overrides.

## Tech constraints

- Postgres 16, **Flyway** migrations. `ddl-auto` no more than `validate`. Migrations are
  **append-only** once applied — never edit an applied Flyway file.
- Outbound HTTP uses **`RestClient`**, not `RestTemplate`.
- **Resilience4j** for retry + rate limiting on external APIs.
- `@Scheduled` for nightly jobs (single instance; no ShedLock).
- `springdoc-openapi` publishes `/v3/api-docs`. Frontend DTO types are **generated** from the
  OpenAPI spec via `openapi-typescript` — do not hand-write DTO types.
- Errors use `ProblemDetail`. Dates use `Instant`/`LocalDate` with explicit `@JsonFormat`.
- Testing: JUnit 5, Testcontainers (Postgres), WireMock for external API stubs.

## Working agreements

- Ask before adding any dependency not in the agreed stack, or before changing the money
  representation.
- Every phase ships with tests. Money math, allocation, and FX get explicit edge-case tests
  (zero-value cards, single-source averages, missing FX rate, stale prices, lot of 1, lot of 500).
- Secrets live in `.env` / Spring config, never committed. `.env.example` is the template.
- Prefer boring, explicit code over clever abstraction.
- When an external API's real response shape differs from an assumption, show the actual
  payload before adapting the model.
- Commit often with descriptive messages.

## Local development

```bash
# 1. Start Postgres
cp .env.example .env         # first time only
docker compose up -d

# 2. Backend (built/tested on Java 21)
cd backend
./mvnw verify                # runs tests
./mvnw spring-boot:run       # http://localhost:8080/api/health

# 3. Frontend
cd frontend
npm install
npm run dev                  # http://localhost:5173
npm run build                # type-check (strict) + production build
```

> **Java note:** the backend targets Java 21. If your default `mvn` runs on a newer JDK, use
> the bundled `./mvnw` with `JAVA_HOME` pointed at a JDK 21 install.
