import { BookingResult, BookingSummaryResult } from "../../application/booking-result";
import { BookingResponseDto } from "./booking.dto";
import { BookingSummaryResponseDto } from "./booking-summary.dto";

// Application result → transport DTO (seat view → nested ref; class-transformer
// handles Date → ISO string at the wire boundary).
export function toBookingDto(result: BookingResult): BookingResponseDto {
  return {
    id: result.id,
    status: result.status,
    sessionId: result.sessionId,
    cabinId: result.cabinId,
    guestCount: result.guestCount,
    totalPriceCents: result.totalPriceCents,
    expiresAt: result.expiresAt,
    confirmedAt: result.confirmedAt,
    cancelledAt: result.cancelledAt,
    createdAt: result.createdAt,
    seats: result.seats.map((seat) => ({
      seatId: seat.seatId,
      seat: { rowLabel: seat.rowLabel, number: seat.number, tier: seat.tier },
    })),
    cabin: result.cabin,
    payment: result.payment,
  };
}

export function toBookingSummaryDto(result: BookingSummaryResult): BookingSummaryResponseDto {
  return {
    id: result.id,
    status: result.status,
    sessionId: result.sessionId,
    guestCount: result.guestCount,
    totalPriceCents: result.totalPriceCents,
    expiresAt: result.expiresAt,
    createdAt: result.createdAt,
  };
}
