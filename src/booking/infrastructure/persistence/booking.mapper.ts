import { Booking } from "../../domain/booking";
import { Prisma } from "../../../generated/prisma/client";

// Selection + row → aggregate reconstitution. The booking's captured seats are all
// its booking_seats (the `active` flag is a release marker the repository manages,
// not part of the aggregate's identity of what it booked).
export const bookingSelect = {
  id: true,
  memberId: true,
  sessionId: true,
  cabinId: true,
  status: true,
  guestCount: true,
  totalPriceCents: true,
  expiresAt: true,
  confirmedAt: true,
  cancelledAt: true,
  createdAt: true,
  seats: { select: { seatId: true } },
  payment: { select: { status: true, amountCents: true, providerRef: true } },
} satisfies Prisma.BookingSelect;

type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

export function toBooking(row: BookingRow): Booking {
  return Booking.restore({
    id: row.id,
    memberId: row.memberId,
    sessionId: row.sessionId,
    cabinId: row.cabinId,
    status: row.status,
    guestCount: row.guestCount,
    totalCents: row.totalPriceCents,
    seatIds: row.seats.map((s) => s.seatId),
    expiresAt: row.expiresAt,
    confirmedAt: row.confirmedAt,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    payment: row.payment
      ? {
          status: row.payment.status,
          amountCents: row.payment.amountCents,
          providerRef: row.payment.providerRef,
        }
      : null,
  });
}
