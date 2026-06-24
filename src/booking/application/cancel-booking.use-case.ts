import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { NotFoundError } from "../../shared/domain/errors";
import { BookingRepository } from "../domain/booking.repository";
import { BookingPolicy } from "./booking-policy";
import { BookingRef, BookingResult, composeBookingResult } from "./booking-result";
import { loadOwnedBooking } from "./load-owned-booking";
import { PaymentGateway } from "./payment-gateway";

// Use-case interactor: cancel a confirmed booking per the refund policy
//. The aggregate computes the refund and forbids cancelling a
// non-CONFIRMED booking or one after the session has started (409); the gateway
// settles the refund. Idempotent on an already CANCELLED booking.
export class CancelBookingUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly payment: PaymentGateway,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
    private readonly clock: Clock,
    private readonly config: BookingPolicy,
  ) {}

  async execute(ref: BookingRef): Promise<BookingResult> {
    const booking = await loadOwnedBooking(this.repo, this.members, ref);

    if (booking.status === "CANCELLED") {
      return composeBookingResult(booking, this.catalog);
    }

    const session = await this.catalog.getSessionForBooking(booking.sessionId);
    if (!session) {
      throw new NotFoundError(`Session ${booking.sessionId} not found`);
    }

    const refund = booking.cancel(this.clock.now(), session.startsAt, {
      refundWindowHours: this.config.refundWindowHours,
      partialRefundPercent: this.config.partialRefundPercent,
    });
    await this.payment.refund(booking.id, refund.cents);
    await this.repo.save(booking);

    return composeBookingResult(booking, this.catalog);
  }
}
