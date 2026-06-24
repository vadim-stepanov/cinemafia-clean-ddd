import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/shared/infrastructure/persistence/prisma.service";

describe("Browse /sessions (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let hallId: string;
  let movieId: string;
  let premiereId: string;
  let comboId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hall = await prisma.hall.create({
      data: {
        name: "E2E Hall",
        seats: {
          create: [
            { rowLabel: "A", number: 1, tier: "PREMIUM" },
            { rowLabel: "A", number: 2, tier: "RECLINER" },
          ],
        },
        cabins: { create: [{ name: "E2E Cabin", capacity: 4 }] },
      },
      select: { id: true },
    });
    hallId = hall.id;

    const movie = await prisma.movie.create({
      data: { title: "E2E Movie", durationMin: 100 },
      select: { id: true },
    });
    movieId = movie.id;

    const premiere = await prisma.session.create({
      data: {
        hallId,
        kind: "PREMIERE",
        startsAt: new Date("2026-08-01T20:00:00.000Z"),
        endsAt: new Date("2026-08-01T23:00:00.000Z"),
        minLoyaltyDegree: 3,
        basePriceStandardCents: 2000,
        basePriceReclinerCents: 3000,
        basePricePremiumCents: 4500,
        cabinPriceCents: 16000,
        movies: { create: [{ movieId, position: 1 }] },
      },
      select: { id: true },
    });
    premiereId = premiere.id;

    const combo = await prisma.session.create({
      data: {
        hallId,
        kind: "COMBO",
        startsAt: new Date("2026-08-05T19:00:00.000Z"),
        endsAt: new Date("2026-08-05T23:00:00.000Z"),
        basePriceStandardCents: 1000,
        basePriceReclinerCents: 1800,
        basePricePremiumCents: 3000,
        cabinPriceCents: 9000,
        movies: { create: [{ movieId, position: 1 }] },
      },
      select: { id: true },
    });
    comboId = combo.id;
  });

  afterAll(async () => {
    await prisma.session.deleteMany({ where: { id: { in: [premiereId, comboId] } } });
    await prisma.movie.deleteMany({ where: { id: movieId } });
    await prisma.hall.deleteMany({ where: { id: hallId } });
    await app.close();
  });

  it("lists sessions (public, no identity) sorted by startsAt with price + bundle preview", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/sessions").expect(200);
    const ours = (res.body as { id: string }[]).filter((s) => [premiereId, comboId].includes(s.id));
    expect(ours.map((s) => s.id)).toEqual([premiereId, comboId]); // startsAt asc

    const premiere = ours.find((s) => s.id === premiereId) as Record<string, unknown>;
    expect(premiere).toMatchObject({
      kind: "PREMIERE",
      minLoyaltyDegree: 3,
      basePricePremiumCents: 4500,
      hall: { id: hallId, name: "E2E Hall" },
    });
    expect((premiere.movies as unknown[]).length).toBe(1);
  });

  it("filters by kind", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/sessions")
      .query({ kind: "COMBO" })
      .expect(200);
    const ids = (res.body as { id: string }[]).map((s) => s.id);
    expect(ids).toContain(comboId);
    expect(ids).not.toContain(premiereId);
  });

  it("returns session detail with hall layout, ordered bundle and (empty) takenSeatIds", async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/sessions/${premiereId}`)
      .expect(200);
    expect(res.body).toMatchObject({
      id: premiereId,
      kind: "PREMIERE",
      hall: { id: hallId, name: "E2E Hall" },
      takenSeatIds: [],
    });
    expect((res.body.hall.seats as unknown[]).length).toBe(2);
    expect((res.body.hall.cabins as unknown[]).length).toBe(1);
  });

  it("404 for an unknown session", async () => {
    await request(app.getHttpServer()).get("/api/v1/sessions/does-not-exist").expect(404);
  });
});
