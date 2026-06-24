import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/shared/infrastructure/persistence/prisma.service";

describe("Booking hold (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const proUser = "u-e2e-pro";
  const basicUser = "u-e2e-basic";
  let hallId: string;
  let movieId: string;
  let openSessionId: string;
  let gatedSessionId: string;
  let seatA1: string;
  let seatA2: string;
  let seatA3: string;
  const memberIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hall = await prisma.hall.create({
      data: {
        name: "Booking E2E Hall",
        seats: {
          create: [
            { rowLabel: "A", number: 1, tier: "PREMIUM" },
            { rowLabel: "A", number: 2, tier: "STANDARD" },
            { rowLabel: "A", number: 3, tier: "RECLINER" },
          ],
        },
      },
      select: { id: true, seats: { orderBy: { number: "asc" }, select: { id: true } } },
    });
    hallId = hall.id;
    [seatA1, seatA2, seatA3] = hall.seats.map((s) => s.id);

    const movie = await prisma.movie.create({
      data: { title: "Booking E2E Movie", durationMin: 100 },
      select: { id: true },
    });
    movieId = movie.id;

    const baseSession = {
      hallId,
      endsAt: new Date("2026-09-01T23:00:00.000Z"),
      basePriceStandardCents: 1000,
      basePriceReclinerCents: 1800,
      basePricePremiumCents: 3000,
      cabinPriceCents: 9000,
      movies: { create: [{ movieId, position: 1 }] },
    };
    const open = await prisma.session.create({
      data: {
        ...baseSession,
        kind: "COMBO",
        startsAt: new Date("2026-09-01T20:00:00.000Z"),
        minLoyaltyDegree: 0,
      },
      select: { id: true },
    });
    openSessionId = open.id;
    const gated = await prisma.session.create({
      data: {
        ...baseSession,
        kind: "SPECIAL_EVENT",
        startsAt: new Date("2026-09-02T20:00:00.000Z"),
        minLoyaltyDegree: 5,
      },
      select: { id: true },
    });
    gatedSessionId = gated.id;

    const validFrom = new Date("2026-01-01T00:00:00.000Z");
    const validUntil = new Date("2999-01-01T00:00:00.000Z");
    const pro = await prisma.member.create({
      data: {
        userId: proUser,
        displayName: "E2E Pro",
        loyaltyDegree: 6,
        membership: { create: { tier: "PRO", status: "ACTIVE", guestQuota: 4, validFrom, validUntil } },
      },
      select: { id: true },
    });
    const basic = await prisma.member.create({
      data: {
        userId: basicUser,
        displayName: "E2E Basic",
        loyaltyDegree: 0,
        membership: { create: { tier: "BASIC", status: "ACTIVE", guestQuota: 1, validFrom, validUntil } },
      },
      select: { id: true },
    });
    memberIds.push(pro.id, basic.id);
  });

  afterAll(async () => {
    await prisma.booking.deleteMany({ where: { sessionId: { in: [openSessionId, gatedSessionId] } } });
    await prisma.session.deleteMany({ where: { id: { in: [openSessionId, gatedSessionId] } } });
    await prisma.member.deleteMany({ where: { id: { in: memberIds } } });
    await prisma.movie.deleteMany({ where: { id: movieId } });
    await prisma.hall.deleteMany({ where: { id: hallId } });
    await app.close();
  });

  it("holds seats: 201 HELD, total = priced seats minus PRO discount", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", proUser)
      .send({ sessionId: openSessionId, seatIds: [seatA1, seatA2] })
      .expect(201);

    expect(res.body).toMatchObject({
      status: "HELD",
      sessionId: openSessionId,
      // (PREMIUM 3000 + STANDARD 1000) - 10% PRO discount = 3600
      totalPriceCents: 3600,
      cabin: null,
      payment: null,
    });
    expect(res.body.seats.map((s: { seatId: string }) => s.seatId).sort()).toEqual(
      [seatA1, seatA2].sort(),
    );
    expect(typeof res.body.expiresAt).toBe("string");
  });

  it("403 for a loyalty-gated session below the minimum", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", basicUser)
      .send({ sessionId: gatedSessionId, seatIds: [seatA1] })
      .expect(403);
  });

  it("400 when the guest count exceeds the quota", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", basicUser)
      .send({ sessionId: openSessionId, seatIds: [seatA2], guestCount: 2 })
      .expect(400);
  });

  it("409 when a seat is already held (contention guard)", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", proUser)
      .send({ sessionId: openSessionId, seatIds: [seatA3] })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .set("X-User-Id", basicUser)
      .send({ sessionId: openSessionId, seatIds: [seatA3] })
      .expect(409);
  });

  it("401 without identity", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/bookings/hold")
      .send({ sessionId: openSessionId, seatIds: [seatA1] })
      .expect(401);
  });
});
