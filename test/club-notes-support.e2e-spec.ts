import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PrismaService } from "../src/shared/infrastructure/persistence/prisma.service";

describe("Club Notes + Support (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const activeUser = "u-cn-active"; // PRO active + confirmed booking
  const noBookingUser = "u-cn-nobooking"; // BASIC active, no booking
  const nonMember = "u-cn-nomember"; // no member profile
  let hallId: string;
  let movieId: string;
  let sessionId: string;
  const memberIds: string[] = [];
  const ticketIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const hall = await prisma.hall.create({ data: { name: "CN Hall" }, select: { id: true } });
    hallId = hall.id;
    const movie = await prisma.movie.create({
      data: { title: "CN Movie", durationMin: 100 },
      select: { id: true },
    });
    movieId = movie.id;
    const session = await prisma.session.create({
      data: {
        hallId,
        kind: "COMBO",
        startsAt: new Date("2026-11-01T20:00:00.000Z"),
        endsAt: new Date("2026-11-01T23:00:00.000Z"),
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
    const active = await prisma.member.create({
      data: {
        userId: activeUser,
        displayName: "Don Active",
        loyaltyDegree: 5,
        membership: { create: { tier: "PRO", status: "ACTIVE", guestQuota: 4, validFrom, validUntil } },
      },
      select: { id: true },
    });
    const noBooking = await prisma.member.create({
      data: {
        userId: noBookingUser,
        displayName: "No Booking",
        loyaltyDegree: 0,
        membership: { create: { tier: "BASIC", status: "ACTIVE", guestQuota: 1, validFrom, validUntil } },
      },
      select: { id: true },
    });
    memberIds.push(active.id, noBooking.id);

    // A confirmed booking for the active member → may post a note.
    await prisma.booking.create({
      data: {
        memberId: active.id,
        sessionId,
        status: "CONFIRMED",
        guestCount: 0,
        totalPriceCents: 3000,
        confirmedAt: new Date(),
      },
    });
  });

  afterAll(async () => {
    await prisma.clubNote.deleteMany({ where: { sessionId } });
    await prisma.supportTicket.deleteMany({ where: { id: { in: ticketIds } } });
    await prisma.booking.deleteMany({ where: { sessionId } });
    await prisma.session.deleteMany({ where: { id: sessionId } });
    await prisma.member.deleteMany({ where: { id: { in: memberIds } } });
    await prisma.movie.deleteMany({ where: { id: movieId } });
    await prisma.hall.deleteMany({ where: { id: hallId } });
    await app.close();
  });

  const notes = () => `/api/v1/sessions/${sessionId}/notes`;

  it("lists notes for an active member (empty initially)", async () => {
    const res = await request(app.getHttpServer()).get(notes()).set("X-User-Id", activeUser).expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it("403 for a non-member, 404 for an unknown session", async () => {
    await request(app.getHttpServer()).get(notes()).set("X-User-Id", nonMember).expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/sessions/does-not-exist/notes")
      .set("X-User-Id", activeUser)
      .expect(404);
  });

  it("posts a note when the member has a confirmed booking (201) and lists it", async () => {
    const created = await request(app.getHttpServer())
      .post(notes())
      .set("X-User-Id", activeUser)
      .send({ body: "What a night at the Cinemafia." })
      .expect(201);
    expect(created.body).toMatchObject({
      body: "What a night at the Cinemafia.",
      member: { displayName: "Don Active" },
    });

    const list = await request(app.getHttpServer()).get(notes()).set("X-User-Id", activeUser).expect(200);
    expect((list.body as { id: string }[]).some((n) => n.id === created.body.id)).toBe(true);
  });

  it("403 when posting without a confirmed booking", async () => {
    await request(app.getHttpServer())
      .post(notes())
      .set("X-User-Id", noBookingUser)
      .send({ body: "I did not attend." })
      .expect(403);
  });

  it("opens a support ticket (201, OPEN) — even without a member profile", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/support")
      .set("X-User-Id", nonMember)
      .send({ subject: "Cabin heating", body: "The Crew Cabin was a little cold tonight." })
      .expect(201);
    expect(res.body).toMatchObject({ subject: "Cabin heating", status: "OPEN" });
    ticketIds.push(res.body.id as string);
  });

  it("401 opening a ticket without identity", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/support")
      .send({ subject: "x", body: "y" })
      .expect(401);
  });
});
