import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PaymentGateway, PaymentResult, RefundResult } from "../src/booking/application/payment-gateway";
import { PrismaService } from "../src/shared/infrastructure/persistence/prisma.service";

interface Seeded {
  hallId: string;
  movieId: string;
  sessionId: string;
  seatIds: string[];
  memberId: string;
}

async function seed(prisma: PrismaService, userId: string): Promise<Seeded> {
  const hall = await prisma.hall.create({
    data: {
      name: "Confirm E2E Hall",
      seats: {
        create: [
          { rowLabel: "A", number: 1, tier: "PREMIUM" },
          { rowLabel: "A", number: 2, tier: "STANDARD" },
        ],
      },
    },
    select: { id: true, seats: { orderBy: { number: "asc" }, select: { id: true } } },
  });
  const movie = await prisma.movie.create({
    data: { title: "Confirm E2E Movie", durationMin: 100 },
    select: { id: true },
  });
  const session = await prisma.session.create({
    data: {
      hallId: hall.id,
      kind: "COMBO",
      startsAt: new Date("2026-10-01T20:00:00.000Z"),
      endsAt: new Date("2026-10-01T23:00:00.000Z"),
      minLoyaltyDegree: 0,
      basePriceStandardCents: 1000,
      basePriceReclinerCents: 1800,
      basePricePremiumCents: 3000,
      cabinPriceCents: 9000,
      movies: { create: [{ movieId: movie.id, position: 1 }] },
    },
    select: { id: true },
  });
  const member = await prisma.member.create({
    data: {
      userId,
      displayName: "Confirm E2E",
      loyaltyDegree: 2,
      membership: {
        create: {
          tier: "PRO",
          status: "ACTIVE",
          guestQuota: 4,
          validFrom: new Date("2026-01-01T00:00:00.000Z"),
          validUntil: new Date("2999-01-01T00:00:00.000Z"),
        },
      },
    },
    select: { id: true },
  });
  return {
    hallId: hall.id,
    movieId: movie.id,
    sessionId: session.id,
    seatIds: hall.seats.map((s) => s.id),
    memberId: member.id,
  };
}

function cleanup(prisma: PrismaService, s: Seeded): Promise<unknown> {
  return prisma.booking
    .deleteMany({ where: { sessionId: s.sessionId } })
    .then(() => prisma.session.deleteMany({ where: { id: s.sessionId } }))
    .then(() => prisma.member.deleteMany({ where: { id: s.memberId } }))
    .then(() => prisma.movie.deleteMany({ where: { id: s.movieId } }))
    .then(() => prisma.hall.deleteMany({ where: { id: s.hallId } }));
}

async function waitForLoyalty(prisma: PrismaService, memberId: string, expected: number): Promise<number> {
  for (let i = 0; i < 50; i++) {
    const m = await prisma.member.findUnique({ where: { id: memberId }, select: { loyaltyDegree: true } });
    if (m && m.loyaltyDegree === expected) return m.loyaltyDegree;
    await new Promise((r) => setTimeout(r, 20));
  }
  const m = await prisma.member.findUnique({ where: { id: memberId }, select: { loyaltyDegree: true } });
  return m?.loyaltyDegree ?? -1;
}

describe("Booking confirm (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let s: Seeded;
  const userId = "u-confirm-ok";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    s = await seed(prisma, userId);
  });

  afterAll(async () => {
    await cleanup(prisma, s);
    await app.close();
  });

  it("confirms a held booking (200), pays, and accrues loyalty via the event", async () => {
    const hold = await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", userId)
      .send({ sessionId: s.sessionId, seatIds: [s.seatIds[0]] })
      .expect(201);
    const bookingId = hold.body.id as string;

    const confirm = await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set("X-User-Id", userId)
      .expect(200);
    expect(confirm.body).toMatchObject({
      status: "CONFIRMED",
      // PREMIUM 3000 - 10% PRO discount, locked at hold
      payment: { status: "SUCCEEDED", amountCents: 2700 },
    });

    // BookingConfirmed → loyalty accrual (2 → 3), eventual-consistent.
    expect(await waitForLoyalty(prisma, s.memberId, 3)).toBe(3);
  });

  it("is idempotent: a second confirm returns CONFIRMED without re-accruing loyalty", async () => {
    const hold = await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", userId)
      .send({ sessionId: s.sessionId, seatIds: [s.seatIds[1]] })
      .expect(201);
    const bookingId = hold.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set("X-User-Id", userId)
      .expect(200);
    expect(await waitForLoyalty(prisma, s.memberId, 4)).toBe(4);

    await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set("X-User-Id", userId)
      .expect(200);
    // Still 4 — idempotent confirm does not dispatch a second event.
    await new Promise((r) => setTimeout(r, 100));
    const m = await prisma.member.findUnique({ where: { id: s.memberId }, select: { loyaltyDegree: true } });
    expect(m?.loyaltyDegree).toBe(4);
  });
});

class AlwaysFailPayment extends PaymentGateway {
  charge(bookingId: string): Promise<PaymentResult> {
    return Promise.resolve({ outcome: "FAILED", providerRef: `pay_${bookingId}` });
  }
  refund(bookingId: string): Promise<RefundResult> {
    return Promise.resolve({ providerRef: `rfnd_${bookingId}` });
  }
}

describe("Booking confirm — payment failure (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let s: Seeded;
  const userId = "u-confirm-fail";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PaymentGateway)
      .useClass(AlwaysFailPayment)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    s = await seed(prisma, userId);
  });

  afterAll(async () => {
    await cleanup(prisma, s);
    await app.close();
  });

  it("fails the charge → 402, booking EXPIRED, seat freed for re-hold", async () => {
    const hold = await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", userId)
      .send({ sessionId: s.sessionId, seatIds: [s.seatIds[0]] })
      .expect(201);
    const bookingId = hold.body.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set("X-User-Id", userId)
      .expect(402);

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true },
    });
    expect(booking?.status).toBe("EXPIRED");

    // The seat is released — it can be held again.
    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", userId)
      .send({ sessionId: s.sessionId, seatIds: [s.seatIds[0]] })
      .expect(201);
  });
});
