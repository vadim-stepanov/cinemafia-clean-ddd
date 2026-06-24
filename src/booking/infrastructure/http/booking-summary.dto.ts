import { ApiProperty } from "@nestjs/swagger";
import { Expose } from "class-transformer";
import { BOOKING_STATUSES } from "../../domain/booking";
import type { BookingStatus } from "../../domain/booking";

export class BookingSummaryResponseDto {
  @Expose()
  @ApiProperty()
  id!: string;

  @Expose()
  @ApiProperty({ enum: [...BOOKING_STATUSES] })
  status!: BookingStatus;

  @Expose()
  @ApiProperty()
  sessionId!: string;

  @Expose()
  @ApiProperty()
  guestCount!: number;

  @Expose()
  @ApiProperty()
  totalPriceCents!: number;

  @Expose()
  @ApiProperty({ type: String, format: "date-time", nullable: true })
  expiresAt!: Date | null;

  @Expose()
  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: Date;
}
