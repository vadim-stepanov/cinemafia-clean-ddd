import { SupportTicket } from "./support-ticket";

export abstract class SupportTicketRepository {
  abstract add(ticket: SupportTicket): Promise<void>;
}
