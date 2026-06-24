import { Body, Controller, HttpCode, Post, SerializeOptions } from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiSecurity, ApiTags } from "@nestjs/swagger";
import { CurrentUserId } from "../../../shared/infrastructure/auth/current-user.decorator";
import { CreateSupportTicketUseCase, SupportTicketResult } from "../../application/create-support-ticket.use-case";
import { CreateSupportTicketDto } from "./create-support-ticket.dto";
import { SupportTicketResponseDto } from "./support-ticket.dto";

// Interface adapter: open a support ticket (requires identity).
@ApiTags("support")
@ApiBearerAuth()
@ApiSecurity("X-User-Id")
@SerializeOptions({ type: SupportTicketResponseDto, excludeExtraneousValues: true })
@Controller("support")
export class SupportController {
  constructor(private readonly createTicket: CreateSupportTicketUseCase) {}

  @Post()
  @HttpCode(201)
  @ApiCreatedResponse({ type: SupportTicketResponseDto })
  async create(
    @CurrentUserId() userId: string,
    @Body() dto: CreateSupportTicketDto,
  ): Promise<SupportTicketResponseDto> {
    const result = await this.createTicket.execute({
      userId,
      subject: dto.subject,
      body: dto.body,
    });
    return toDto(result);
  }
}

function toDto(result: SupportTicketResult): SupportTicketResponseDto {
  return {
    id: result.id,
    subject: result.subject,
    body: result.body,
    status: result.status,
    createdAt: result.createdAt,
  };
}
