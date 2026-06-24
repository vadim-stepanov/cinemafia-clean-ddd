import { Module } from "@nestjs/common";
import { MemberLoyalty } from "../members/application/member-loyalty";
import { MembersModule } from "../members/members.module";
import { AccrueLoyaltyUseCase } from "./application/accrue-loyalty.use-case";
import { BookingConfirmedLoyaltyListener } from "./infrastructure/booking-confirmed.listener";

// Reactive context: no controller, no tables of its own. It listens for
// BookingConfirmed and accrues loyalty through the members port.
@Module({
  imports: [MembersModule],
  providers: [
    {
      provide: AccrueLoyaltyUseCase,
      useFactory: (members: MemberLoyalty) => new AccrueLoyaltyUseCase(members),
      inject: [MemberLoyalty],
    },
    BookingConfirmedLoyaltyListener,
  ],
})
export class LoyaltyModule {}
