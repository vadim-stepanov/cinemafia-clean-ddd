import { Module } from "@nestjs/common";
import { HasConfirmedBookingUseCase } from "../booking/application/has-confirmed-booking.use-case";
import { BookingModule } from "../booking/booking.module";
import { CatalogReads } from "../catalog/application/catalog-reads";
import { CatalogModule } from "../catalog/catalog.module";
import { MemberDirectory } from "../members/application/member-directory";
import { MembersModule } from "../members/members.module";
import { Clock } from "../shared/domain/clock";
import { IdGenerator } from "../shared/domain/id-generator";
import { ListClubNotesUseCase } from "./application/list-club-notes.use-case";
import { PostClubNoteUseCase } from "./application/post-club-note.use-case";
import { ClubNoteRepository } from "./domain/club-note.repository";
import { ClubNotesController } from "./infrastructure/http/club-notes.controller";
import { PrismaClubNoteRepository } from "./infrastructure/persistence/prisma-club-note.repository";

// Thin members-only context: every cross-context check goes through a neighbour's
// published port (members, catalog, booking). One-way deps on all three; none
// depend on it.
@Module({
  imports: [MembersModule, CatalogModule, BookingModule],
  controllers: [ClubNotesController],
  providers: [
    { provide: ClubNoteRepository, useClass: PrismaClubNoteRepository },
    {
      provide: ListClubNotesUseCase,
      useFactory: (repo: ClubNoteRepository, members: MemberDirectory, catalog: CatalogReads) =>
        new ListClubNotesUseCase(repo, members, catalog),
      inject: [ClubNoteRepository, MemberDirectory, CatalogReads],
    },
    {
      provide: PostClubNoteUseCase,
      useFactory: (
        repo: ClubNoteRepository,
        members: MemberDirectory,
        catalog: CatalogReads,
        bookings: HasConfirmedBookingUseCase,
        clock: Clock,
        ids: IdGenerator,
      ) => new PostClubNoteUseCase(repo, members, catalog, bookings, clock, ids),
      inject: [ClubNoteRepository, MemberDirectory, CatalogReads, HasConfirmedBookingUseCase, Clock, IdGenerator],
    },
  ],
})
export class ClubNotesModule {}
