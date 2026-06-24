import { MemberDirectory } from "../../members/application/member-directory";
import { BookingRepository } from "../domain/booking.repository";
import { BookingSummaryResult, toBookingSummary } from "./booking-result";

// Use-case interactor: the caller's own bookings (newest first). Unknown user → [].
export class ListBookingsUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly members: MemberDirectory,
  ) {}

  async execute(userId: string): Promise<BookingSummaryResult[]> {
    const member = await this.members.findForBooking(userId);
    if (!member) {
      return [];
    }
    const bookings = await this.repo.listByMember(member.id);
    return bookings.map(toBookingSummary);
  }
}
