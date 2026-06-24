# Cinemafia — Clean Architecture + DDD

A NestJS backend for **Cinemafia**, a movie‑fan‑club cinema network, built with
**Clean Architecture + tactical DDD**: concentric layers with the **dependency
rule** pointing inward, thin **use‑cases (interactors)** orchestrating a **rich
domain model** — aggregates that enforce their own invariants, value objects, a
domain policy, and **domain events as first‑class objects**.

This repository is one implementation in a portfolio series that builds the **same
domain across several server‑side architectures**, so the architectural
differences stand out against an unchanging domain. It is project **#4**, and it
**conforms to the REST contract frozen by the Layered baseline (#1)** — same
endpoints, same DTO shapes. Architecture changes how the code is *organized*, not
the external contract.

> 👉 Compare with the siblings: **[Layered](https://github.com/vadim-stepanov/cinemafia-layered)** (#1),
> **[Modular Monolith](https://github.com/vadim-stepanov/cinemafia-modular)** (#2),
> **[Hexagonal](https://github.com/vadim-stepanov/cinemafia-hexagonal)** (#3).

> Runs locally only; it is never deployed. The domain is a vehicle for
> demonstrating backend architecture, not a real business.

---

## The domain

Cinemafia is framed as a **club for film fans**, not a ticket marketplace. Two
ideas drive the whole model:

- **Curated sessions, not single screenings.** A *session* bundles one or more
  movies into a themed event — a genre block, a mixed combo, a marathon, a
  director's cut, a special event with guests, or a premiere.
- **Two independent axes of status.** Paid **membership** is the entry ticket to
  the club (tiers `BASIC` / `PLUS` / `PRO`, with a lifecycle and a guest quota).
  Earned **loyalty degree** is your standing in the inner circle — it accumulates
  from confirmed bookings and unlocks gated sessions and a larger guest quota. You
  *pay* to get in; you *earn* your way up.

The **signature domain logic** is resolving **entitlements** from
`(membership tier, loyalty degree)` — the effective guest quota, the member
discount, and whether a member may access a gated session. Here it is a **domain
policy** (`EntitlementsPolicy`) that aggregates resolve *through* (`member.entitlements(policy)`),
unit‑tested without a framework or a database.

### Booking lifecycle

A booking captures seats (by tier) or a whole group cabin, holds them under a TTL,
and then moves through a small state machine — owned by the `Booking` **aggregate**:

```mermaid
stateDiagram-v2
    [*] --> HELD: hold — capture + price-lock + TTL
    HELD --> CONFIRMED: confirm — emulated payment succeeds
    HELD --> EXPIRED: TTL sweep / payment failed
    CONFIRMED --> CANCELLED: cancel — refund policy
```

Seat and cabin **contention** ("two people grab the last seat") is resolved in the
database: partial unique indexes guarantee a resource is held or confirmed by at
most one active booking per session — the one invariant a single aggregate instance
cannot see.

---

## What "Clean + DDD" means here

**Clean Architecture = concentric layers + the dependency rule.** Source
dependencies point only **inward**, toward the domain:

```
Frameworks & Drivers (NestJS · Prisma · HTTP)   ← outermost
  └─ Interface Adapters (controllers · presenters · repository impls)
       └─ Application (use-case interactors + repository/gateway interfaces)
            └─ Domain (aggregates · value objects · domain services · events)
```

`domain/` and `application/` are **framework‑free** — no `@nestjs/*`, no
`PrismaClient`. Only the outer layers know the framework. (The two outer rings are
collapsed into a single `infrastructure/` folder per context — a mainstream NestJS
pragmatism; the boundary that actually carries the inversion is *domain/application
vs infrastructure*.)

That much it shares with the Hexagonal sibling (#3), which already isolated a
framework‑free core. **What #4 adds is the texture of that core: a rich,
invariant‑enforcing object model instead of a thin one.**

### The differentiator: a rich domain model

In #3 the core was deliberately **thin** — data records plus a service that holds
the logic. Here the business logic lives **in the objects themselves**:

- **Aggregates enforce their own invariants.** The `Booking` aggregate owns its
  state machine and refuses invalid transitions; it cannot exist in an invalid
  state. The logic is *in the object*, not spread across a service and SQL:

  ```ts
  // booking/domain/booking.ts — the aggregate guards itself
  static hold(input: HoldInput): Booking {
    if (input.guestCount > input.effectiveGuestQuota) {
      throw new ValidationError(`Guest count ${input.guestCount} exceeds quota …`);
    }
    // the total is computed here, from the captured seats + discount, via Money —
    // so it is always consistent with the booking (an aggregate invariant)
    const total = base.minusPercent(input.discountPercent);
    return new Booking({ status: "HELD", total, /* … */ });
  }

  confirm(now: Date, payment: { amountCents: number; providerRef: string }): void {
    this.assertHoldLive(now, "confirm");          // HELD and not expired, or it throws
    this.props.status = "CONFIRMED";
    this.record(new BookingConfirmed(this.props.id, this.props.memberId, …)); // ← event born here
  }
  ```

- **Value objects carry meaning and validation.** Money is `Money` (integer cents,
  `minusPercent`, never a float), loyalty is `LoyaltyDegree` (non‑negative,
  monotonic) — not bare `number`s.

- **Domain events are first‑class objects.** The aggregate **records** an event as
  part of changing state; the use‑case pulls events *after* the transaction commits
  and dispatches them. Loyalty accrual and notifications react out of the booking
  transaction:

  ```ts
  // booking/application/confirm-booking.use-case.ts — the interactor only orchestrates
  booking.confirm(now, { amountCents: booking.total.cents, providerRef });
  await this.repo.save(booking);                       // guarded transition (commit)
  this.dispatcher.dispatch(booking.pullDomainEvents()); // ← after commit, in-process
  ```

The use‑cases stay **thin**: they load an aggregate, call a behavior on it, save,
and dispatch. The invariants are not theirs to enforce — they belong to the model.

### Honest scope: richness where it pays

The model is rich **only where there are invariants and state transitions** —
`Booking`, `Member`, `Money`, entitlements. The `catalog` context is a deliberately
**thin read context** (plain read types + one query port, no aggregate), and
`ClubNote` is a plain entity. *Clean + DDD does not mean "an aggregate per table"* —
you spend the modeling effort where it earns its keep, and that contrast is part of
the point.

---

## Key decisions & trade‑offs (the honest part)

The load‑bearing decisions and their trade‑offs:

- **Invariants split between the aggregate and the DB.** One‑instance
  invariants (a valid transition, guests ≤ quota, seats‑xor‑cabin, a consistent
  total) live *in* the `Booking` aggregate. The cross‑instance one — *no two
  bookings hold the same seat* — and the optimistic `HELD→CONFIRMED` guard live in
  the database/repository (partial unique indexes, status‑guarded updates), because
  a single aggregate instance cannot see them. Saying this out loud matters:
  "the aggregate enforces everything" would be misleading.
- **Reference other aggregates/contexts by identity, no cross‑context FK.**
  Foreign keys exist only *within* a context/aggregate; cross‑context links are id
  columns. Integrity across contexts is a domain concern (use‑cases + ports), not a
  database constraint — the same tables as #1, a different integrity model.
- **The total is an aggregate invariant; the aggregate owns its identity.**
  `Booking.hold(...)` computes the total itself via `Money`; the id is minted in the
  application (`crypto.randomUUID`) before persisting, not assigned by the DB.
- **Use‑cases are concrete, framework‑free interactors.** Only *output*
  dependencies (repositories, gateways) are abstracted, because only those need
  inverting; the controller→interactor edge already points inward. (Contrast #3,
  which modeled *every* use‑case as an abstract driving port.)
- **Cross‑context integration on published ports directly.** A context
  depends on a neighbour's published port as‑is; a wrapper port is introduced only
  to break a cycle (`browse`'s `SeatAvailability` inverts onto `booking`) or to swap
  infrastructure (`PaymentGateway`). (Contrast #3's ACL port + adapter per
  neighbour.)
- **In‑process domain events, dispatched after commit.** Reactions
  (loyalty, notifications) are eventual‑consistent and out of the booking
  transaction — not a saga, not an outbox. Brokers belong to the distributed
  projects (#5+).
- **Highest modeling tax in the cluster.** Aggregates, value objects,
  row↔aggregate mappers and events‑as‑objects are real overhead, heavier than
  #1–#3 on the CRUD‑ish parts. Clean + DDD pays off where domain complexity and
  invariants actually exist — and Cinemafia is thin in places, which is itself the
  talking point.

---

## Project structure

A **layered slice per bounded context** — each context carries its own
`domain / application / infrastructure`, and dependencies only point inward:

```
src/
├── shared/
│   ├── domain/         # AggregateRoot base, Money / LoyaltyDegree value objects,
│   │                   # EntitlementsPolicy (signature), domain errors,
│   │                   # Clock / DomainEventDispatcher / IdGenerator ports
│   └── infrastructure/ # config (zod), prisma, auth, exception filter, health,
│                       # system clock · event-emitter dispatcher · crypto id generator
├── catalog/            # sessions/halls/seats/cabins — headless thin read context
├── members/            # /me + Member aggregate; publishes MemberDirectory / MemberLoyalty
├── booking/            # hold → confirm → cancel → expiry (the rich core)
│   ├── domain/         # Booking aggregate (state machine + invariants) + events + repository
│   ├── application/    # use-case interactors + PaymentGateway port + result/policy types
│   └── infrastructure/ # http · persistence (mapper + tx) · payment · schedule
├── browse/             # public /sessions read — composition over catalog + booking
├── loyalty/            # reacts to BookingConfirmed — no tables, no controller
├── notifications/      # emulated channel — reacts to events
├── club-notes/         # members-only notes (thin entity)
└── support/            # emulated tickets — SupportTicket aggregate raises an event
```

The Prisma models are a **persistence concern**: the domain works with its own
aggregates/value objects and the repository maps `row ↔ aggregate` at the boundary.
The schema is split by context under [`prisma/schema/`](prisma/schema), with
cross‑context references by id only.

### Context map

Solid arrows are calls through ports (a use‑case calling a neighbour's published
port, or an adapter bridging onto one); dashed arrows are in‑process domain events.
**Every arrow points one way — the context graph is acyclic.**

```mermaid
flowchart TD
    Client([Client]) -->|HTTP /api/v1| browse
    Client --> members
    Client --> booking
    Client --> cn["club-notes"]
    Client --> support

    browse --> catalog["catalog · headless read"]
    browse -->|SeatAvailability| booking
    booking -->|CatalogReads| catalog
    booking -->|MemberDirectory| members
    booking --> ent["EntitlementsPolicy ⟵ signature (shared/domain)"]
    members --> ent
    cn --> members
    cn --> catalog
    cn --> booking
    support --> members

    booking -. BookingConfirmed .-> loyalty
    booking -. BookingConfirmed .-> notifications["notifications · emulated"]
    support -. SupportTicketCreated .-> notifications
    loyalty -. MemberLoyalty .-> members
```

---

## Tech stack

TypeScript · NestJS 11 · Prisma 7 + PostgreSQL · Docker Compose · Vitest +
supertest · ESLint (flat) + Prettier. No Redis or message broker — in‑process
events, Postgres‑backed hold TTL and seat contention. (Those belong to the
distributed implementations in the series.)

---

## Getting started

Requires Node 24 (see `.nvmrc`) and Docker.

```bash
cp .env.example .env        # local config (Postgres on host port 5445)
docker compose up -d        # start PostgreSQL
npm install
npm run prisma:generate     # generate the Prisma client
npm run prisma:migrate      # apply migrations
npm run db:seed             # load demo data (optional, recommended)
npm run start:dev           # http://localhost:3000
```

- **Swagger UI:** http://localhost:3000/docs · **OpenAPI spec:** `/docs-json`
- **Health probe:** http://localhost:3000/api/health
- **Tests:** `npm test` (unit) and `npm run test:e2e` (needs Postgres running)

> The Docker Postgres runs on host port **5445** so this repo can run alongside its
> sibling implementations in the series without a port clash.

### Trying it out

All authenticated routes accept an emulated identity via the `X-User-Id` header (or
a `Bearer` token). The seed creates demo members you can act as:

| User          | Membership | Loyalty | Notes                       |
| ------------- | ---------- | ------- | --------------------------- |
| `u-boss`      | PRO        | 8       | full access, biggest quota  |
| `u-capo`      | PLUS       | 4       | mid tier                    |
| `u-associate` | BASIC      | 1       | entry tier                  |
| `u-rookie`    | —          | 0       | no membership               |
| `u-lapsed`    | EXPIRED    | 2       | membership no longer active |

```bash
curl localhost:3000/api/v1/sessions
curl localhost:3000/api/v1/me -H "X-User-Id: u-boss"
```

A ready‑made **Bruno collection** in [`/bruno`](bruno) walks the whole vertical
flow (browse → me → hold → confirm → notes → cancel → support). Open it with the
Bruno app or the VS Code Bruno extension and select the `local` environment.

It represents one booking's lifecycle, so it is **stateful**:

- The easiest way is Bruno's **Run** (collection runner) — it executes the requests
  in order, passes ids between them, and ends with `cancel`, which frees the seat,
  so you can run it again and again.
- Running requests **individually** also works: the read requests and `hold` are
  self‑sufficient (the `local` environment defaults to the seeded `demo-session` /
  `demo-seat`), while `confirm` / `cancel` need the `bookingId` produced by `hold`.
- The seed is a **full reset**: `npm run db:seed` (or `npm run db:reset`) wipes the
  domain tables and re‑inserts the same fixed demo dataset — it never accumulates
  duplicates. Run it whenever you want a clean slate (e.g. if a stale hold makes
  `hold` return `409`).

---

## API contract

This repository **conforms to** the canonical REST contract defined by the Layered
baseline (#1). The machine‑readable artifact is committed at
[`docs/openapi.json`](docs/openapi.json); an e2e test builds the live `/docs-json`
and verifies it matches **exactly** (same paths, operations and DTO schemas — zero
drift). Conventions: global prefix `/api` with URI versioning (`/api/v1/...`); infra
routes (`/api/health`) are version‑neutral; money is integer cents; timestamps are
ISO 8601; a single error shape `{ statusCode, error, message, path, timestamp }`.

| Area     | Endpoints                                                                                    | Context |
| -------- | -------------------------------------------------------------------------------------------- | ------- |
| Catalog  | `GET /sessions`, `GET /sessions/:id`                                                          | browse → catalog + booking |
| Identity | `GET /me`                                                                                     | members |
| Booking  | `POST /bookings/hold` · `/:id/confirm` · `/:id/cancel`, `GET /bookings`, `GET /bookings/:id`  | booking |
| Club     | `GET/POST /sessions/:id/notes`                                                                | club-notes |
| Support  | `POST /support`                                                                              | support |

---

## Emulated boundaries

Peripheral mechanisms that are not the subject of the demo are **working proxies
that emulate behavior**, not dead stubs. They are output ports of the use‑cases —
swapping the fake for a real implementation is a DI rebind, and the domain never
changes:

- **Auth** — issues/decodes a token, or accepts an `X-User-Id` header. No
  passwords, OTP or sessions.
- **Payment** (`PaymentGateway` port) — a charge/refund gateway that simulates
  latency, a configurable failure rate, and idempotency by key.
- **Notifications** (`NotificationGateway` port) — logs the "delivery" instead of
  sending anything.

---

## Testing

- **Unit on the domain model, as plain objects.** The aggregates need no fakes at
  all — you exercise the state machine directly (`Booking.hold(...).confirm(...)`),
  assert invariants throw, and check that `pullDomainEvents()` yields
  `BookingConfirmed`. Value objects (`Money`, `LoyaltyDegree`) and the
  `EntitlementsPolicy` are pure‑TS tests.
- **Unit on the use‑cases, with no database.** A use‑case is a plain class built
  with **in‑memory repositories** and stub gateways — no Nest, no Postgres, no DI
  container.
- **End‑to‑end** (supertest, real Prisma + Postgres) on the canonical flow
  (hold → confirm → cancel → expiry), the seat‑contention race (409), the
  `BookingConfirmed → loyalty` accrual through the real in‑process event, the
  club‑notes gating, and **exact contract conformance** against the frozen
  `openapi.json`.

---

## Author

Vadim Stepanov — fullstack engineer.

- GitHub: [@vadim-stepanov](https://github.com/vadim-stepanov)
- LinkedIn: [linkedin.com/in/vadim-stepanov-98936150/](https://www.linkedin.com/in/vadim-stepanov-98936150/)
- Email: vadim.stepanov.mailbox@gmail.com

---

## License

MIT.
