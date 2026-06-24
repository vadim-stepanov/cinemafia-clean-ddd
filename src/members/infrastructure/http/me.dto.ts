import { ApiProperty } from "@nestjs/swagger";
import { Expose, Type } from "class-transformer";
import { MEMBERSHIP_STATUSES, MEMBERSHIP_TIERS } from "../../../shared/domain/membership";
import type { MembershipStatus, MembershipTier } from "../../../shared/domain/membership";

export class MembershipDto {
  @Expose()
  @ApiProperty({ enum: [...MEMBERSHIP_TIERS] })
  tier!: MembershipTier;

  @Expose()
  @ApiProperty({ enum: [...MEMBERSHIP_STATUSES] })
  status!: MembershipStatus;

  @Expose()
  @ApiProperty({ type: String, format: "date-time" })
  validUntil!: Date;
}

export class EntitlementsDto {
  @Expose()
  @ApiProperty({ description: "base(tier) + loyalty bonus." })
  effectiveGuestQuota!: number;

  @Expose()
  @ApiProperty()
  discountPercent!: number;

  @Expose()
  @ApiProperty()
  canEarlyAccess!: boolean;
}

export class MeResponseDto {
  @Expose()
  @ApiProperty()
  userId!: string;

  @Expose()
  @ApiProperty()
  displayName!: string;

  @Expose()
  @ApiProperty()
  loyaltyDegree!: number;

  @Expose()
  @Type(() => MembershipDto)
  @ApiProperty({ type: MembershipDto, nullable: true })
  membership!: MembershipDto | null;

  @Expose()
  @Type(() => EntitlementsDto)
  @ApiProperty({ type: EntitlementsDto })
  entitlements!: EntitlementsDto;
}
