import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { BOOKING_CONFIRMED } from "../../booking/domain/events";
import type { BookingConfirmed } from "../../booking/domain/events";
import { AccrueLoyaltyUseCase } from "../application/accrue-loyalty.use-case";

// Reaction to BookingConfirmed: accrue the member's loyalty. Runs out of the
// booking transaction (in-process event), eventual-consistent by design.
@Injectable()
export class BookingConfirmedLoyaltyListener {
  constructor(private readonly accrue: AccrueLoyaltyUseCase) {}

  @OnEvent(BOOKING_CONFIRMED)
  onBookingConfirmed(event: BookingConfirmed): Promise<void> {
    return this.accrue.execute(event.memberId);
  }
}
