import { CatalogReads } from "../../catalog/application/catalog-reads";
import { SeatTier } from "../../catalog/domain/session";
import { Booking, BookingStatus, PaymentStatus } from "../domain/booking";

// Identifies a booking acted on by an authenticated user (ownership is checked in
// the use-case). The transport adapter maps path + identity into this.
export interface BookingRef {
  userId: string;
  bookingId: string;
}

// Enriched result the booking use-cases return: the aggregate's own data plus the
// catalog seat/cabin display the HTTP adapter maps into BookingResponseDto.
export interface BookingSeatView {
  seatId: string;
  rowLabel: string;
  number: number;
  tier: SeatTier;
}

export interface BookingPaymentView {
  status: PaymentStatus;
  amountCents: number;
}

export interface BookingResult {
  id: string;
  status: BookingStatus;
  sessionId: string;
  cabinId: string | null;
  guestCount: number;
  totalPriceCents: number;
  expiresAt: Date | null;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  seats: BookingSeatView[];
  cabin: { id: string; name: string } | null;
  payment: BookingPaymentView | null;
}

// Lean projection for the list endpoint (no catalog enrichment needed).
export interface BookingSummaryResult {
  id: string;
  status: BookingStatus;
  sessionId: string;
  guestCount: number;
  totalPriceCents: number;
  expiresAt: Date | null;
  createdAt: Date;
}

export function toBookingSummary(booking: Booking): BookingSummaryResult {
  return {
    id: booking.id,
    status: booking.status,
    sessionId: booking.sessionId,
    guestCount: booking.guestCount,
    totalPriceCents: booking.total.cents,
    expiresAt: booking.expiresAt,
    createdAt: booking.createdAt,
  };
}

// Compose a result by resolving the booking's seat/cabin display from the catalog
// (used by confirm/get, which load the aggregate and need its display data).
export async function composeBookingResult(
  booking: Booking,
  catalog: CatalogReads,
): Promise<BookingResult> {
  const seatIds = [...booking.seatIds];
  const seatInfos = seatIds.length > 0 ? await catalog.getSeatsByIds(seatIds) : [];
  const byId = new Map(seatInfos.map((seat) => [seat.id, seat]));
  const seats: BookingSeatView[] = seatIds.map((seatId) => {
    const info = byId.get(seatId);
    return {
      seatId,
      rowLabel: info?.rowLabel ?? "",
      number: info?.number ?? 0,
      tier: info?.tier ?? "STANDARD",
    };
  });
  const cabinInfo = booking.cabinId ? await catalog.getCabinById(booking.cabinId) : null;
  return toBookingResult(booking, seats, cabinInfo ? { id: cabinInfo.id, name: cabinInfo.name } : null);
}

// Compose the transport-facing result from the aggregate and the catalog display
// data the use-case already resolved (seat rows/tiers, cabin name).
export function toBookingResult(
  booking: Booking,
  seats: BookingSeatView[],
  cabin: { id: string; name: string } | null,
): BookingResult {
  return {
    id: booking.id,
    status: booking.status,
    sessionId: booking.sessionId,
    cabinId: booking.cabinId,
    guestCount: booking.guestCount,
    totalPriceCents: booking.total.cents,
    expiresAt: booking.expiresAt,
    confirmedAt: booking.confirmedAt,
    cancelledAt: booking.cancelledAt,
    createdAt: booking.createdAt,
    seats,
    cabin,
    payment: booking.payment,
  };
}
