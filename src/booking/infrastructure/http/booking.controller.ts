import { Body, Controller, Get, HttpCode, Param, Post, SerializeOptions } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentUserId } from "../../../shared/infrastructure/auth/current-user.decorator";
import { CancelBookingUseCase } from "../../application/cancel-booking.use-case";
import { ConfirmBookingUseCase } from "../../application/confirm-booking.use-case";
import { GetBookingUseCase } from "../../application/get-booking.use-case";
import { HoldBookingUseCase } from "../../application/hold-booking.use-case";
import { ListBookingsUseCase } from "../../application/list-bookings.use-case";
import { BookingResponseDto } from "./booking.dto";
import { BookingSummaryResponseDto } from "./booking-summary.dto";
import { HoldBookingDto } from "./hold-booking.dto";
import { toBookingDto, toBookingSummaryDto } from "./booking.mapper";

// Interface adapter: maps identity + transport DTO → command, calls the use-case,
// maps the result → response DTO. Requires identity (the global AuthGuard).
@ApiTags("bookings")
@ApiBearerAuth()
@ApiSecurity("X-User-Id")
@Controller("bookings")
export class BookingController {
  constructor(
    private readonly holdBooking: HoldBookingUseCase,
    private readonly confirmBooking: ConfirmBookingUseCase,
    private readonly cancelBooking: CancelBookingUseCase,
    private readonly getBooking: GetBookingUseCase,
    private readonly listBookings: ListBookingsUseCase,
  ) {}

  @Post("hold")
  @HttpCode(201)
  @SerializeOptions({ type: BookingResponseDto, excludeExtraneousValues: true })
  @ApiCreatedResponse({ type: BookingResponseDto })
  async hold(
    @CurrentUserId() userId: string,
    @Body() dto: HoldBookingDto,
  ): Promise<BookingResponseDto> {
    const result = await this.holdBooking.execute({
      userId,
      sessionId: dto.sessionId,
      seatIds: dto.seatIds,
      cabinId: dto.cabinId,
      guestCount: dto.guestCount,
    });
    return toBookingDto(result);
  }

  @Post(":id/confirm")
  @HttpCode(200)
  @SerializeOptions({ type: BookingResponseDto, excludeExtraneousValues: true })
  @ApiOkResponse({ type: BookingResponseDto })
  async confirm(
    @CurrentUserId() userId: string,
    @Param("id") id: string,
  ): Promise<BookingResponseDto> {
    return toBookingDto(await this.confirmBooking.execute({ userId, bookingId: id }));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @SerializeOptions({ type: BookingResponseDto, excludeExtraneousValues: true })
  @ApiOkResponse({ type: BookingResponseDto })
  async cancel(
    @CurrentUserId() userId: string,
    @Param("id") id: string,
  ): Promise<BookingResponseDto> {
    return toBookingDto(await this.cancelBooking.execute({ userId, bookingId: id }));
  }

  @Get(":id")
  @SerializeOptions({ type: BookingResponseDto, excludeExtraneousValues: true })
  @ApiOkResponse({ type: BookingResponseDto })
  @ApiNotFoundResponse({ description: "No such booking for the caller." })
  async get(@CurrentUserId() userId: string, @Param("id") id: string): Promise<BookingResponseDto> {
    return toBookingDto(await this.getBooking.execute({ userId, bookingId: id }));
  }

  @Get()
  @SerializeOptions({ type: BookingSummaryResponseDto, excludeExtraneousValues: true })
  @ApiOkResponse({ type: BookingSummaryResponseDto, isArray: true })
  async list(@CurrentUserId() userId: string): Promise<BookingSummaryResponseDto[]> {
    const results = await this.listBookings.execute(userId);
    return results.map(toBookingSummaryDto);
  }
}
