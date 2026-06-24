import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { BookingRepository } from "../domain/booking.repository";
import { BookingRef, BookingResult, composeBookingResult } from "./booking-result";
import { loadOwnedBooking } from "./load-owned-booking";

// Use-case interactor: fetch one of the caller's own bookings (404 otherwise).
export class GetBookingUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
  ) {}

  async execute(ref: BookingRef): Promise<BookingResult> {
    const booking = await loadOwnedBooking(this.repo, this.members, ref);
    return composeBookingResult(booking, this.catalog);
  }
}
