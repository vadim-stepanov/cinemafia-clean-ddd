import { MemberDirectory } from "../../members/application/member-directory";
import { NotFoundError } from "../../shared/domain/errors";
import { Booking } from "../domain/booking";
import { BookingRepository } from "../domain/booking.repository";
import { BookingRef } from "./booking-result";

// Shared by confirm/cancel/get: load a booking only if it belongs to the
// authenticated user. A missing or foreign booking is reported as not found (404) —
// ownership is never leaked.
export async function loadOwnedBooking(
  repo: BookingRepository,
  members: MemberDirectory,
  ref: BookingRef,
): Promise<Booking> {
  const member = await members.findForBooking(ref.userId);
  const booking = member ? await repo.byId(ref.bookingId) : null;
  if (!member || !booking || booking.memberId !== member.id) {
    throw new NotFoundError(`Booking ${ref.bookingId} not found`);
  }
  return booking;
}
