import { Module } from "@nestjs/common";
import { MemberDirectory } from "../members/application/member-directory";
import { MembersModule } from "../members/members.module";
import { Clock } from "../shared/domain/clock";
import { DomainEventDispatcher } from "../shared/domain/domain-event";
import { IdGenerator } from "../shared/domain/id-generator";
import { CreateSupportTicketUseCase } from "./application/create-support-ticket.use-case";
import { SupportTicketRepository } from "./domain/support-ticket.repository";
import { SupportController } from "./infrastructure/http/support.controller";
import { PrismaSupportTicketRepository } from "./infrastructure/persistence/prisma-support-ticket.repository";

// Thin emulated context: opening a ticket records SupportTicketCreated, which the
// notifications listener reacts to (the async path even in a monolith).
@Module({
  imports: [MembersModule],
  controllers: [SupportController],
  providers: [
    { provide: SupportTicketRepository, useClass: PrismaSupportTicketRepository },
    {
      provide: CreateSupportTicketUseCase,
      useFactory: (
        repo: SupportTicketRepository,
        members: MemberDirectory,
        clock: Clock,
        ids: IdGenerator,
        dispatcher: DomainEventDispatcher,
      ) => new CreateSupportTicketUseCase(repo, members, clock, ids, dispatcher),
      inject: [SupportTicketRepository, MemberDirectory, Clock, IdGenerator, DomainEventDispatcher],
    },
  ],
})
export class SupportModule {}
