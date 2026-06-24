import { Injectable } from "@nestjs/common";
import { GetTakenSeatIdsUseCase } from "../../../booking/application/get-taken-seat-ids.use-case";
import { SeatAvailability } from "../../application/seat-availability";

// Adapter: implements browse's SeatAvailability port by delegating to booking's
// published taken-seats query. Replaces the placeholder now that booking exists —
// a DI rebind, browse's core unchanged.
@Injectable()
export class BookingSeatAvailability extends SeatAvailability {
  constructor(private readonly takenSeatIds: GetTakenSeatIdsUseCase) {
    super();
  }

  getTakenSeatIds(sessionId: string): Promise<string[]> {
    return this.takenSeatIds.execute(sessionId);
  }
}
