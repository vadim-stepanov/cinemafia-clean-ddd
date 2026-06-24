import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { EntitlementsPolicy } from "../../shared/domain/entitlements.policy";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../shared/domain/errors";
import { IdGenerator } from "../../shared/domain/id-generator";
import { Booking, HoldSelection } from "../domain/booking";
import { BookingRepository } from "../domain/booking.repository";
import { BookingPolicy } from "./booking-policy";
import { BookingResult, BookingSeatView, toBookingResult } from "./booking-result";

export interface HoldBookingCommand {
  userId: string;
  sessionId: string;
  seatIds?: string[];
  cabinId?: string;
  guestCount?: number;
}

// Use-case interactor (framework-free): orchestrates the member/catalog reads, the
// signature policy and the Booking aggregate, then persists. Cross-instance
// concerns (atomic capture, contention) are the repository's; one-instance
// invariants (quota, total) are the aggregate's.
export class HoldBookingUseCase {
  constructor(
    private readonly repo: BookingRepository,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
    private readonly policy: EntitlementsPolicy,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly config: BookingPolicy,
  ) {}

  async execute(command: HoldBookingCommand): Promise<BookingResult> {
    const seatIds = command.seatIds ?? [];
    const wantsSeats = seatIds.length > 0;
    const wantsCabin = Boolean(command.cabinId);
    if (wantsSeats === wantsCabin) {
      throw new ValidationError("Provide either seatIds or cabinId, not both");
    }

    const member = await this.members.findForBooking(command.userId);
    if (!member) {
      throw new NotFoundError(`No member profile for user ${command.userId}`);
    }

    const session = await this.catalog.getSessionForBooking(command.sessionId);
    if (!session) {
      throw new NotFoundError(`Session ${command.sessionId} not found`);
    }

    const now = this.clock.now();
    if (session.startsAt <= now) {
      throw new ConflictError("Session has already started");
    }

    const entitlements = this.policy.resolve(member.membership, member.loyaltyDegree);
    const accessible = this.policy.canAccessSession(
      member.loyaltyDegree,
      entitlements.canEarlyAccess,
      { minLoyaltyDegree: session.minLoyaltyDegree, earlyAccessUntil: session.earlyAccessUntil },
      now,
    );
    if (!accessible) {
      throw new ForbiddenError("Not eligible for this session");
    }

    let selection: HoldSelection;
    let seatViews: BookingSeatView[];
    let cabin: { id: string; name: string } | null = null;
    if (wantsSeats) {
      const seats = await this.catalog.getSeatsByIds(seatIds);
      const inHall = seats.filter((seat) => seat.hallId === session.hallId);
      if (inHall.length !== seatIds.length) {
        throw new ValidationError("One or more seats do not belong to this session's hall");
      }
      selection = { kind: "seats", seats: inHall.map((s) => ({ seatId: s.id, tier: s.tier })) };
      seatViews = inHall.map((s) => ({
        seatId: s.id,
        rowLabel: s.rowLabel,
        number: s.number,
        tier: s.tier,
      }));
    } else {
      const cabinInfo = await this.catalog.getCabinById(command.cabinId!);
      if (!cabinInfo || cabinInfo.hallId !== session.hallId) {
        throw new ValidationError("Cabin does not belong to this session's hall");
      }
      selection = { kind: "cabin", cabinId: cabinInfo.id };
      seatViews = [];
      cabin = { id: cabinInfo.id, name: cabinInfo.name };
    }

    const booking = Booking.hold({
      id: this.ids.next(),
      memberId: member.id,
      sessionId: session.id,
      selection,
      guestCount: command.guestCount ?? 0,
      effectiveGuestQuota: entitlements.effectiveGuestQuota,
      discountPercent: entitlements.discountPercent,
      prices: {
        standardCents: session.basePriceStandardCents,
        reclinerCents: session.basePriceReclinerCents,
        premiumCents: session.basePricePremiumCents,
        cabinCents: session.cabinPriceCents,
      },
      now,
      holdTtlSeconds: this.config.holdTtlSeconds,
    });

    await this.repo.add(booking);
    return toBookingResult(booking, seatViews, cabin);
  }
}
