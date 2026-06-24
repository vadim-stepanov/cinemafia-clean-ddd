import { Clock } from "../../shared/domain/clock";
import { BookingRepository } from "../domain/booking.repository";

// Use-case interactor: expire every hold whose TTL has lapsed and free its seats.
// Driven by a scheduled adapter; returns how many were expired.
export class SweepExpiredHoldsUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly clock: Clock,
  ) {}

  execute(): Promise<number> {
    return this.repo.sweepExpiredHolds(this.clock.now());
  }
}
