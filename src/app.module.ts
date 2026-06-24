import { Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { ScheduleModule } from "@nestjs/schedule";
import { ConfigModule } from "./shared/infrastructure/config/config.module";
import { PrismaModule } from "./shared/infrastructure/persistence/prisma.module";
import { AuthModule } from "./shared/infrastructure/auth/auth.module";
import { SystemModule } from "./shared/infrastructure/system.module";
import { HealthModule } from "./shared/infrastructure/health/health.module";
import { SharedModule } from "./shared/shared.module";
import { CatalogModule } from "./catalog/catalog.module";
import { BrowseModule } from "./browse/browse.module";
import { MembersModule } from "./members/members.module";
import { BookingModule } from "./booking/booking.module";
import { LoyaltyModule } from "./loyalty/loyalty.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ClubNotesModule } from "./club-notes/club-notes.module";
import { SupportModule } from "./support/support.module";

// Composition root (outermost ring). Shared infrastructure + domain services are
// wired here; the remaining bounded-context modules (catalog, booking, browse,
// loyalty, notifications, club-notes, support) land next, each binding its domain
// output ports to infrastructure adapters via DI.
@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    SystemModule,
    SharedModule,
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    HealthModule,
    CatalogModule,
    BrowseModule,
    MembersModule,
    BookingModule,
    LoyaltyModule,
    NotificationsModule,
    ClubNotesModule,
    SupportModule,
  ],
})
export class AppModule {}
