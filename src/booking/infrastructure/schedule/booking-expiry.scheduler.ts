import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import { SweepExpiredHoldsUseCase } from "../../application/sweep-expired-holds.use-case";

const SWEEP_INTERVAL_MS = 30_000;

// Driven adapter: the background process. Every 30s it runs the sweep use-case;
// the schedule library is an infrastructure detail kept out of the application.
@Injectable()
export class BookingExpiryScheduler {
  private readonly logger = new Logger(BookingExpiryScheduler.name);

  constructor(private readonly sweep: SweepExpiredHoldsUseCase) {}

  @Interval(SWEEP_INTERVAL_MS)
  async run(): Promise<void> {
    const expired = await this.sweep.execute();
    if (expired > 0) {
      this.logger.log(`Expired ${expired} stale hold(s)`);
    }
  }
}
