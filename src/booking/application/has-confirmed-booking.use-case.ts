import { BookingRepository } from "../domain/booking.repository";

// Use-case interactor: whether a member has a confirmed booking for a session.
// Published for the club-notes post gate (it may only note sessions it attended).
export class HasConfirmedBookingUseCase {
  constructor(private readonly repo: BookingRepository) {}

  execute(memberId: string, sessionId: string): Promise<boolean> {
    return this.repo.hasConfirmedBooking(memberId, sessionId);
  }
}
