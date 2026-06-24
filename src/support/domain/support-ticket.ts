import { AggregateRoot } from "../../shared/domain/aggregate-root";
import { ValidationError } from "../../shared/domain/errors";
import { SupportTicketCreated } from "./events";

export type SupportTicketStatus = "OPEN" | "CLOSED";

export const SUPPORT_TICKET_STATUSES: readonly SupportTicketStatus[] = ["OPEN", "CLOSED"];

interface SupportTicketProps {
  id: string;
  memberId: string | null;
  subject: string;
  body: string;
  status: SupportTicketStatus;
  createdAt: Date;
}

// Thin aggregate root: an emulated support ticket. It records SupportTicketCreated
// on open — a use-case dispatches it after commit so the notification reaction runs
// out of the transaction (the same domain-event pattern as booking).
export class SupportTicket extends AggregateRoot {
  private constructor(private readonly props: SupportTicketProps) {
    super();
  }

  static open(input: {
    id: string;
    memberId: string | null;
    subject: string;
    body: string;
    now: Date;
  }): SupportTicket {
    const subject = input.subject.trim();
    const body = input.body.trim();
    if (subject.length === 0 || body.length === 0) {
      throw new ValidationError("Support ticket subject and body must not be empty");
    }
    const ticket = new SupportTicket({
      id: input.id,
      memberId: input.memberId,
      subject,
      body,
      status: "OPEN",
      createdAt: input.now,
    });
    ticket.record(new SupportTicketCreated(ticket.props.id, subject, input.now));
    return ticket;
  }

  get id(): string {
    return this.props.id;
  }
  get subject(): string {
    return this.props.subject;
  }
  get body(): string {
    return this.props.body;
  }
  get status(): SupportTicketStatus {
    return this.props.status;
  }
  get memberId(): string | null {
    return this.props.memberId;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
}
