import { MemberDirectory } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { DomainEventDispatcher } from "../../shared/domain/domain-event";
import { IdGenerator } from "../../shared/domain/id-generator";
import { SupportTicket, SupportTicketStatus } from "../domain/support-ticket";
import { SupportTicketRepository } from "../domain/support-ticket.repository";

export interface CreateSupportTicketCommand {
  userId: string;
  subject: string;
  body: string;
}

export interface SupportTicketResult {
  id: string;
  subject: string;
  body: string;
  status: SupportTicketStatus;
  createdAt: Date;
}

// Use-case interactor: open a ticket, linking it to a member profile if there is
// one (resolved through the members port). The aggregate records
// SupportTicketCreated; the use-case dispatches it after commit for the
// notifications reaction.
export class CreateSupportTicketUseCase {
  constructor(
    private readonly repo: SupportTicketRepository,
    private readonly members: MemberDirectory,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly dispatcher: DomainEventDispatcher,
  ) {}

  async execute(command: CreateSupportTicketCommand): Promise<SupportTicketResult> {
    const member = await this.members.findForBooking(command.userId);
    const ticket = SupportTicket.open({
      id: this.ids.next(),
      memberId: member?.id ?? null,
      subject: command.subject,
      body: command.body,
      now: this.clock.now(),
    });

    await this.repo.add(ticket);
    this.dispatcher.dispatch(ticket.pullDomainEvents());

    return {
      id: ticket.id,
      subject: ticket.subject,
      body: ticket.body,
      status: ticket.status,
      createdAt: ticket.createdAt,
    };
  }
}
