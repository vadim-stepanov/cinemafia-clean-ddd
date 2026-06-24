import { Controller, Get, SerializeOptions } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentUserId } from "../../../shared/infrastructure/auth/current-user.decorator";
import { GetMeUseCase, MeResult } from "../../application/get-me.use-case";
import { MeResponseDto } from "./me.dto";

// Interface adapter: maps identity → query, calls the use-case, maps the result
// into the response DTO. The use-case stays transport-agnostic.
@ApiTags("members")
@ApiBearerAuth()
@ApiSecurity("X-User-Id")
@SerializeOptions({ type: MeResponseDto, excludeExtraneousValues: true })
@Controller("me")
export class MembersController {
  constructor(private readonly getMe: GetMeUseCase) {}

  @Get()
  @ApiOkResponse({ type: MeResponseDto })
  @ApiNotFoundResponse({ description: "No member profile for the authenticated user." })
  async me(@CurrentUserId() userId: string): Promise<MeResponseDto> {
    const result = await this.getMe.execute({ userId });
    return this.toDto(result);
  }

  private toDto(result: MeResult): MeResponseDto {
    return {
      userId: result.userId,
      displayName: result.displayName,
      loyaltyDegree: result.loyaltyDegree,
      membership: result.membership
        ? {
            tier: result.membership.tier,
            status: result.membership.status,
            validUntil: result.membership.validUntil,
          }
        : null,
      entitlements: result.entitlements,
    };
  }
}
