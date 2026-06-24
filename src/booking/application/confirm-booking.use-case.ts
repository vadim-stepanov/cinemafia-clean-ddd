import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { DomainEventDispatcher } from "../../shared/domain/domain-event";
import { ConflictError, PaymentRequiredError } from "../../shared/domain/errors";
import { BookingRepository } from "../domain/booking.repository";
import { BookingRef, BookingResult, composeBookingResult } from "./booking-result";
import { loadOwnedBooking } from "./load-owned-booking";
import { PaymentGateway } from "./payment-gateway";

// Use-case interactor: confirm a held booking through the emulated payment gateway.
// Idempotent (a CONFIRMED booking returns as-is); an expired hold or a failed
// charge is settled and rejected. Domain events are pulled off the aggregate and
// dispatched AFTER the transaction commits — loyalty/notification reactions run out
// of the booking transaction.
export class ConfirmBookingUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly payment: PaymentGateway,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
    private readonly clock: Clock,
    private readonly dispatcher: DomainEventDispatcher,
  ) {}

  async execute(ref: BookingRef): Promise<BookingResult> {
    const booking = await loadOwnedBooking(this.repo, this.members, ref);

    if (booking.status === "CONFIRMED") {
      return composeBookingResult(booking, this.catalog);
    }

    const now = this.clock.now();
    if (booking.status === "HELD" && booking.expiresAt && booking.expiresAt <= now) {
      booking.expire();
      await this.repo.save(booking);
      throw new ConflictError("Hold has expired");
    }
    if (booking.status !== "HELD") {
      throw new ConflictError(`Cannot confirm a ${booking.status} booking`);
    }

    const result = await this.payment.charge(booking.id, booking.total.cents);
    if (result.outcome === "FAILED") {
      booking.failPayment({ amountCents: booking.total.cents, providerRef: result.providerRef });
      await this.repo.save(booking);
      throw new PaymentRequiredError("Payment failed");
    }

    booking.confirm(now, { amountCents: booking.total.cents, providerRef: result.providerRef });
    await this.repo.save(booking);
    this.dispatcher.dispatch(booking.pullDomainEvents());

    return composeBookingResult(booking, this.catalog);
  }
}
