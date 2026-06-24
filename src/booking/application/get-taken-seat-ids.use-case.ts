import { BookingRepository } from "../domain/booking.repository";

// Use-case interactor: the seats currently held or confirmed for a session.
// Published for the browse composition (its SeatAvailability port binds to this),
// so session detail can report takenSeatIds without browse importing booking's core.
export class GetTakenSeatIdsUseCase {
  constructor(private readonly repo: BookingRepository) {}

  execute(sessionId: string): Promise<string[]> {
    return this.repo.activeTakenSeatIds(sessionId);
  }
}
