import { DomainEvent } from "../../shared/domain/domain-event";

export const SUPPORT_TICKET_CREATED = "support.ticket.created";

// Recorded by the SupportTicket aggregate when a ticket is opened; the
// notifications listener reacts to it (the async path even in a monolith).
export class SupportTicketCreated implements DomainEvent {
  readonly name = SUPPORT_TICKET_CREATED;

  constructor(
    readonly ticketId: string,
    readonly subject: string,
    readonly occurredAt: Date,
  ) {}
}
