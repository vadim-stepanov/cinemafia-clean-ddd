import { ApiProperty } from "@nestjs/swagger";
import { Expose } from "class-transformer";
import { SUPPORT_TICKET_STATUSES } from "../../domain/support-ticket";
import type { SupportTicketStatus } from "../../domain/support-ticket";

export class SupportTicketResponseDto {
  @Expose()
  @ApiProperty()
  id!: string;

  @Expose()
  @ApiProperty()
  subject!: string;

  @Expose()
  @ApiProperty()
  body!: string;

  @Expose()
  @ApiProperty({ enum: [...SUPPORT_TICKET_STATUSES] })
  status!: SupportTicketStatus;

  @Expose()
  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: Date;
}
