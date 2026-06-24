import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { BOOKING_CONFIRMED } from "../../booking/domain/events";
import type { BookingConfirmed } from "../../booking/domain/events";
import { SUPPORT_TICKET_CREATED } from "../../support/domain/events";
import type { SupportTicketCreated } from "../../support/domain/events";
import { NotificationGateway } from "../application/notification-gateway";

// Reaction to domain events: emit a notification through the emulated channel.
@Injectable()
export class NotificationsListener {
  constructor(private readonly notifications: NotificationGateway) {}

  @OnEvent(BOOKING_CONFIRMED)
  onBookingConfirmed(event: BookingConfirmed): Promise<void> {
    return this.notifications.send({
      userId: event.memberId,
      subject: "Booking confirmed",
      body: `Your booking ${event.bookingId} is confirmed.`,
    });
  }

  @OnEvent(SUPPORT_TICKET_CREATED)
  onSupportTicketCreated(event: SupportTicketCreated): Promise<void> {
    return this.notifications.send({
      userId: "support",
      subject: "Support ticket received",
      body: `Ticket ${event.ticketId}: ${event.subject}`,
    });
  }
}
