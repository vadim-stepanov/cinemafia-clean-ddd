import { Injectable } from "@nestjs/common";
import { ConflictError } from "../../../shared/domain/errors";
import { PrismaService } from "../../../shared/infrastructure/persistence/prisma.service";
import { Booking } from "../../domain/booking";
import { BookingRepository } from "../../domain/booking.repository";
import { Prisma } from "../../../generated/prisma/client";
import { bookingSelect, toBooking } from "./booking.mapper";

// Repository adapter over Prisma. Owns the transaction; the aggregate is the
// consistency boundary. State transitions are guarded on the expected previous
// status so a concurrent change (e.g. a sweep expiring the hold) is detected.
@Injectable()
export class PrismaBookingRepository extends BookingRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async add(booking: Booking): Promise<void> {
    try {
      await this.prisma.booking.create({
        data: {
          id: booking.id,
          memberId: booking.memberId,
          sessionId: booking.sessionId,
          cabinId: booking.cabinId,
          status: booking.status,
          guestCount: booking.guestCount,
          totalPriceCents: booking.total.cents,
          expiresAt: booking.expiresAt,
          createdAt: booking.createdAt,
          seats: {
            create: booking.seatIds.map((seatId) => ({
              sessionId: booking.sessionId,
              seatId,
              active: true,
            })),
          },
        },
        select: { id: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictError("One or more seats (or the cabin) are no longer available");
      }
      throw error;
    }
  }

  async byId(id: string): Promise<Booking | null> {
    const row = await this.prisma.booking.findUnique({ where: { id }, select: bookingSelect });
    return row ? toBooking(row) : null;
  }

  async listByMember(memberId: string): Promise<Booking[]> {
    const rows = await this.prisma.booking.findMany({
      where: { memberId },
      orderBy: { createdAt: "desc" },
      select: bookingSelect,
    });
    return rows.map(toBooking);
  }

  async activeTakenSeatIds(sessionId: string): Promise<string[]> {
    const rows = await this.prisma.bookingSeat.findMany({
      where: { sessionId, active: true },
      select: { seatId: true },
    });
    return rows.map((row) => row.seatId);
  }

  async hasConfirmedBooking(memberId: string, sessionId: string): Promise<boolean> {
    const row = await this.prisma.booking.findFirst({
      where: { memberId, sessionId, status: "CONFIRMED" },
      select: { id: true },
    });
    return row !== null;
  }

  sweepExpiredHolds(now: Date): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const expired = await tx.booking.findMany({
        where: { status: "HELD", expiresAt: { lte: now } },
        select: { id: true },
      });
      if (expired.length === 0) {
        return 0;
      }
      const ids = expired.map((b) => b.id);
      await tx.booking.updateMany({ where: { id: { in: ids } }, data: { status: "EXPIRED" } });
      await tx.bookingSeat.updateMany({ where: { bookingId: { in: ids } }, data: { active: false } });
      return ids.length;
    });
  }

  save(booking: Booking): Promise<void> {
    switch (booking.status) {
      case "CONFIRMED":
        return this.persistConfirmed(booking);
      case "CANCELLED":
        return this.persistCancelled(booking);
      case "EXPIRED":
        return this.persistExpired(booking);
      default:
        throw new Error(`save() does not handle status ${booking.status}`);
    }
  }

  private persistConfirmed(booking: Booking): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, status: "HELD" },
        data: { status: "CONFIRMED", confirmedAt: booking.confirmedAt },
      });
      if (updated.count === 0) {
        throw new ConflictError("Booking is no longer holdable");
      }
      await this.upsertPayment(tx, booking);
    });
  }

  private persistCancelled(booking: Booking): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, status: "CONFIRMED" },
        data: { status: "CANCELLED", cancelledAt: booking.cancelledAt },
      });
      if (updated.count === 0) {
        throw new ConflictError("Booking is no longer cancellable");
      }
      await tx.bookingSeat.updateMany({
        where: { bookingId: booking.id },
        data: { active: false },
      });
      await this.upsertPayment(tx, booking);
    });
  }

  private persistExpired(booking: Booking): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, status: "HELD" },
        data: { status: "EXPIRED" },
      });
      if (updated.count === 0) {
        throw new ConflictError("Booking is no longer holdable");
      }
      // Release the captured seats so the partial unique index frees them. The
      // cabin index keys on status and frees automatically once EXPIRED.
      await tx.bookingSeat.updateMany({
        where: { bookingId: booking.id },
        data: { active: false },
      });
      if (booking.payment) {
        await this.upsertPayment(tx, booking);
      }
    });
  }

  private upsertPayment(tx: Prisma.TransactionClient, booking: Booking): Promise<unknown> {
    const payment = booking.payment;
    if (!payment) {
      return Promise.resolve();
    }
    const data = {
      status: payment.status,
      amountCents: payment.amountCents,
      providerRef: booking.paymentProviderRef,
    };
    return tx.payment.upsert({
      where: { bookingId: booking.id },
      create: { bookingId: booking.id, ...data },
      update: data,
    });
  }
}
