import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { SweepExpiredHoldsUseCase } from "../src/booking/application/sweep-expired-holds.use-case";
import { PrismaService } from "../src/shared/infrastructure/persistence/prisma.service";

describe("Booking canonical flow (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const userId = "u-flow";
  const otherUser = "u-flow-other";
  let hallId: string;
  let movieId: string;
  let sessionId: string;
  let seatA1: string;
  let seatA2: string;
  const memberIds: string[] = [];

  function hold(user: string, seatId: string): request.Test {
    return request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", user)
      .send({ sessionId, seatIds: [seatId] });
  }

  async function takenSeatIds(): Promise<string[]> {
    const res = await request(app.getHttpServer()).get(`/api/v1/sessions/${sessionId}`).expect(200);
    return res.body.takenSeatIds as string[];
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hall = await prisma.hall.create({
      data: {
        name: "Flow E2E Hall",
        seats: {
          create: [
            { rowLabel: "A", number: 1, tier: "PREMIUM" },
            { rowLabel: "A", number: 2, tier: "STANDARD" },
          ],
        },
      },
      select: { id: true, seats: { orderBy: { number: "asc" }, select: { id: true } } },
    });
    hallId = hall.id;
    [seatA1, seatA2] = hall.seats.map((s) => s.id);

    const movie = await prisma.movie.create({
      data: { title: "Flow E2E Movie", durationMin: 100 },
      select: { id: true },
    });
    movieId = movie.id;

    const session = await prisma.session.create({
      data: {
        hallId,
        kind: "COMBO",
        startsAt: new Date("2026-12-01T20:00:00.000Z"), // far ahead → full refund on cancel
        endsAt: new Date("2026-12-01T23:00:00.000Z"),
        minLoyaltyDegree: 0,
        basePriceStandardCents: 1000,
        basePriceReclinerCents: 1800,
        basePricePremiumCents: 3000,
        cabinPriceCents: 9000,
        movies: { create: [{ movieId, position: 1 }] },
      },
      select: { id: true },
    });
    sessionId = session.id;

    const validFrom = new Date("2026-01-01T00:00:00.000Z");
    const validUntil = new Date("2999-01-01T00:00:00.000Z");
    for (const uid of [userId, otherUser]) {
      const m = await prisma.member.create({
        data: {
          userId: uid,
          displayName: uid,
          loyaltyDegree: 0,
          membership: { create: { tier: "PRO", status: "ACTIVE", guestQuota: 4, validFrom, validUntil } },
        },
        select: { id: true },
      });
      memberIds.push(m.id);
    }
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { sessionId } });
    await prisma.session.deleteMany({ where: { id: sessionId } });
    await prisma.member.deleteMany({ where: { id: { in: memberIds } } });
    await prisma.movie.deleteMany({ where: { id: movieId } });
    await prisma.hall.deleteMany({ where: { id: hallId } });
    await app.close();
  });

  it("runs hold → (taken) → reads → confirm → cancel → (freed)", async () => {
    // Hold
    const held = await hold(userId, seatA1).expect(201);
    const bookingId = held.body.id as string;
    expect(held.body.status).toBe("HELD");

    // Browse reports the seat taken (SeatAvailability rebound to booking — D7)
    expect(await takenSeatIds()).toContain(seatA1);

    // Reads: own booking + list
    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${bookingId}`)
      .set("X-User-Id", userId)
      .expect(200);
    const list = await request(app.getHttpServer())
      .get("/api/v1/bookings")
      .set("X-User-Id", userId)
      .expect(200);
    expect((list.body as { id: string }[]).map((b) => b.id)).toContain(bookingId);

    // Another user cannot see it
    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${bookingId}`)
      .set("X-User-Id", otherUser)
      .expect(404);

    // Confirm
    const confirmed = await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set("X-User-Id", userId)
      .expect(200);
    expect(confirmed.body.status).toBe("CONFIRMED");

    // Cancel → full refund (far outside the window)
    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set("X-User-Id", userId)
      .expect(200);
    expect(cancelled.body).toMatchObject({
      status: "CANCELLED",
      payment: { status: "REFUNDED", amountCents: 2700 }, // PREMIUM 3000 - 10% PRO
    });

    // Seat freed
    expect(await takenSeatIds()).not.toContain(seatA1);

    // Cancel again is idempotent
    await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set("X-User-Id", userId)
      .expect(200);
  });

  it("expiry sweep moves a lapsed hold to EXPIRED and frees its seat", async () => {
    const held = await hold(userId, seatA2).expect(201);
    const bookingId = held.body.id as string;
    expect(await takenSeatIds()).toContain(seatA2);

    // Force the hold past its TTL, then run the sweep use-case directly.
    await prisma.booking.update({
      where: { id: bookingId },
      data: { expiresAt: new Date("2020-01-01T00:00:00.000Z") },
    });
    const swept = await app.get(SweepExpiredHoldsUseCase).execute();
    expect(swept).toBeGreaterThanOrEqual(1);

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true },
    });
    expect(booking?.status).toBe("EXPIRED");
    expect(await takenSeatIds()).not.toContain(seatA2);
  });
});
