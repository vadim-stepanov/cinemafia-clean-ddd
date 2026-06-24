import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsISO8601, IsOptional } from "class-validator";
import { SESSION_KINDS } from "../../../catalog/domain/session";
import type { SessionKind } from "../../../catalog/domain/session";

export class ListSessionsQueryDto {
  @ApiPropertyOptional({ enum: [...SESSION_KINDS], description: "Filter by session kind." })
  @IsOptional()
  @IsIn([...SESSION_KINDS])
  kind?: SessionKind;

  @ApiPropertyOptional({
    description: "ISO 8601 — only sessions starting at or after this instant.",
  })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({
    description: "ISO 8601 — only sessions starting at or before this instant.",
  })
  @IsOptional()
  @IsISO8601()
  to?: string;
}
