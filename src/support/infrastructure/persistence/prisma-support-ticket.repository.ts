import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/infrastructure/persistence/prisma.service";
import { SupportTicket } from "../../domain/support-ticket";
import { SupportTicketRepository } from "../../domain/support-ticket.repository";

@Injectable()
export class PrismaSupportTicketRepository extends SupportTicketRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async add(ticket: SupportTicket): Promise<void> {
    await this.prisma.supportTicket.create({
      data: {
        id: ticket.id,
        memberId: ticket.memberId,
        subject: ticket.subject,
        body: ticket.body,
        status: ticket.status,
        createdAt: ticket.createdAt,
      },
      select: { id: true },
    });
  }
}
