import { Module } from "@nestjs/common";
import { CatalogReads } from "../catalog/application/catalog-reads";
import { CatalogModule } from "../catalog/catalog.module";
import { MemberDirectory } from "../members/application/member-directory";
import { MembersModule } from "../members/members.module";
import { Clock } from "../shared/domain/clock";
import { DomainEventDispatcher } from "../shared/domain/domain-event";
import { EntitlementsPolicy } from "../shared/domain/entitlements.policy";
import { IdGenerator } from "../shared/domain/id-generator";
import { AppConfigService } from "../shared/infrastructure/config/config.service";
import { CancelBookingUseCase } from "./application/cancel-booking.use-case";
import { ConfirmBookingUseCase } from "./application/confirm-booking.use-case";
import { GetBookingUseCase } from "./application/get-booking.use-case";
import { GetTakenSeatIdsUseCase } from "./application/get-taken-seat-ids.use-case";
import { HasConfirmedBookingUseCase } from "./application/has-confirmed-booking.use-case";
import { HoldBookingUseCase } from "./application/hold-booking.use-case";
import { ListBookingsUseCase } from "./application/list-bookings.use-case";
import { PaymentGateway } from "./application/payment-gateway";
import { SweepExpiredHoldsUseCase } from "./application/sweep-expired-holds.use-case";
import { BookingRepository } from "./domain/booking.repository";
import { BookingController } from "./infrastructure/http/booking.controller";
import { FakePaymentGateway } from "./infrastructure/payment/fake-payment.gateway";
import { PrismaBookingRepository } from "./infrastructure/persistence/prisma-booking.repository";
import { BookingExpiryScheduler } from "./infrastructure/schedule/booking-expiry.scheduler";

// Composition for the booking context: bind the domain repository and the payment
// gateway to their adapters, and build the framework-free use-cases via useFactory.
// The catalog and members published ports come from their modules; entitlements
// policy, clock, id generator and event dispatcher are global. The refund/TTL
// policy is read from config here so the application layer never touches it.
@Module({
  imports: [CatalogModule, MembersModule],
  controllers: [BookingController],
  providers: [
    { provide: BookingRepository, useClass: PrismaBookingRepository },
    { provide: PaymentGateway, useClass: FakePaymentGateway },
    {
      provide: HoldBookingUseCase,
      useFactory: (
        repo: BookingRepository,
        members: MemberDirectory,
        catalog: CatalogReads,
        policy: EntitlementsPolicy,
        clock: Clock,
        ids: IdGenerator,
        config: AppConfigService,
      ) =>
        new HoldBookingUseCase(repo, members, catalog, policy, clock, ids, {
          holdTtlSeconds: config.holdTtlSeconds,
          refundWindowHours: config.refundWindowHours,
          partialRefundPercent: config.partialRefundPercent,
        }),
      inject: [
        BookingRepository,
        MemberDirectory,
        CatalogReads,
        EntitlementsPolicy,
        Clock,
        IdGenerator,
        AppConfigService,
      ],
    },
    {
      provide: ConfirmBookingUseCase,
      useFactory: (
        repo: BookingRepository,
        payment: PaymentGateway,
        members: MemberDirectory,
        catalog: CatalogReads,
        clock: Clock,
        dispatcher: DomainEventDispatcher,
      ) => new ConfirmBookingUseCase(repo, payment, members, catalog, clock, dispatcher),
      inject: [BookingRepository, PaymentGateway, MemberDirectory, CatalogReads, Clock, DomainEventDispatcher],
    },
    {
      provide: CancelBookingUseCase,
      useFactory: (
        repo: BookingRepository,
        payment: PaymentGateway,
        members: MemberDirectory,
        catalog: CatalogReads,
        clock: Clock,
        config: AppConfigService,
      ) =>
        new CancelBookingUseCase(repo, payment, members, catalog, clock, {
          holdTtlSeconds: config.holdTtlSeconds,
          refundWindowHours: config.refundWindowHours,
          partialRefundPercent: config.partialRefundPercent,
        }),
      inject: [BookingRepository, PaymentGateway, MemberDirectory, CatalogReads, Clock, AppConfigService],
    },
    {
      provide: GetBookingUseCase,
      useFactory: (repo: BookingRepository, members: MemberDirectory, catalog: CatalogReads) =>
        new GetBookingUseCase(repo, members, catalog),
      inject: [BookingRepository, MemberDirectory, CatalogReads],
    },
    {
      provide: ListBookingsUseCase,
      useFactory: (repo: BookingRepository, members: MemberDirectory) =>
        new ListBookingsUseCase(repo, members),
      inject: [BookingRepository, MemberDirectory],
    },
    {
      provide: GetTakenSeatIdsUseCase,
      useFactory: (repo: BookingRepository) => new GetTakenSeatIdsUseCase(repo),
      inject: [BookingRepository],
    },
    {
      provide: HasConfirmedBookingUseCase,
      useFactory: (repo: BookingRepository) => new HasConfirmedBookingUseCase(repo),
      inject: [BookingRepository],
    },
    {
      provide: SweepExpiredHoldsUseCase,
      useFactory: (repo: BookingRepository, clock: Clock) =>
        new SweepExpiredHoldsUseCase(repo, clock),
      inject: [BookingRepository, Clock],
    },
    BookingExpiryScheduler,
  ],
  exports: [GetTakenSeatIdsUseCase, HasConfirmedBookingUseCase],
})
export class BookingModule {}
