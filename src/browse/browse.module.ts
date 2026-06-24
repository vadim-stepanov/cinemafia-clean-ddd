import { Module } from "@nestjs/common";
import { BookingModule } from "../booking/booking.module";
import { GetTakenSeatIdsUseCase } from "../booking/application/get-taken-seat-ids.use-case";
import { CatalogReads } from "../catalog/application/catalog-reads";
import { CatalogModule } from "../catalog/catalog.module";
import { ListSessionsUseCase } from "./application/list-sessions.use-case";
import { SeatAvailability } from "./application/seat-availability";
import { ViewSessionUseCase } from "./application/view-session.use-case";
import { BookingSeatAvailability } from "./infrastructure/availability/booking-seat-availability";
import { BrowseController } from "./infrastructure/http/browse.controller";

// Composition facade above catalog and booking. Depends downward only, keeping the
// leaf contexts acyclic. SeatAvailability is bound to a booking-backed adapter
// so session detail reports the live taken seats.
@Module({
  imports: [CatalogModule, BookingModule],
  controllers: [BrowseController],
  providers: [
    {
      provide: SeatAvailability,
      useFactory: (takenSeatIds: GetTakenSeatIdsUseCase) =>
        new BookingSeatAvailability(takenSeatIds),
      inject: [GetTakenSeatIdsUseCase],
    },
    {
      provide: ListSessionsUseCase,
      useFactory: (catalog: CatalogReads) => new ListSessionsUseCase(catalog),
      inject: [CatalogReads],
    },
    {
      provide: ViewSessionUseCase,
      useFactory: (catalog: CatalogReads, availability: SeatAvailability) =>
        new ViewSessionUseCase(catalog, availability),
      inject: [CatalogReads, SeatAvailability],
    },
  ],
})
export class BrowseModule {}
