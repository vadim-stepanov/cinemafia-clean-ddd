import { AggregateRoot } from "../../shared/domain/aggregate-root";
import { ConflictError, ValidationError } from "../../shared/domain/errors";
import { Money } from "../../shared/domain/value-objects/money";
import { SeatTier } from "../../catalog/domain/session";
import { BookingConfirmed } from "./events";

export type BookingStatus = "HELD" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED";

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  "HELD",
  "CONFIRMED",
  "CANCELLED",
  "EXPIRED",
];
export const PAYMENT_STATUSES: readonly PaymentStatus[] = [
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "REFUNDED",
];

// Per-seat price table for a session (cents per tier + cabin).
export interface SessionPrices {
  standardCents: number;
  reclinerCents: number;
  premiumCents: number;
  cabinCents: number;
}

// What the hold captures: either a set of tiered seats or a whole cabin.
export type HoldSelection =
  | { kind: "seats"; seats: { seatId: string; tier: SeatTier }[] }
  | { kind: "cabin"; cabinId: string };

export interface HoldInput {
  id: string;
  memberId: string;
  sessionId: string;
  selection: HoldSelection;
  guestCount: number;
  effectiveGuestQuota: number;
  discountPercent: number;
  prices: SessionPrices;
  now: Date;
  holdTtlSeconds: number;
}

interface BookingPayment {
  status: PaymentStatus;
  amount: Money;
  providerRef: string | null;
}

export interface BookingPaymentView {
  status: PaymentStatus;
  amountCents: number;
}

export interface RefundPolicy {
  refundWindowHours: number;
  partialRefundPercent: number;
}

interface BookingProps {
  id: string;
  memberId: string;
  sessionId: string;
  cabinId: string | null;
  status: BookingStatus;
  guestCount: number;
  total: Money;
  seatIds: string[];
  expiresAt: Date | null;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  payment: BookingPayment | null;
}

// Flat persisted shape the repository maps rows into for reconstitution (cents,
// not Money — the VO is rebuilt inside restore so its invariants re-assert).
export interface BookingSnapshot {
  id: string;
  memberId: string;
  sessionId: string;
  cabinId: string | null;
  status: BookingStatus;
  guestCount: number;
  totalCents: number;
  seatIds: string[];
  expiresAt: Date | null;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  payment: { status: PaymentStatus; amountCents: number; providerRef: string | null } | null;
}

// Booking aggregate root — the consistency boundary and the core of the rich
// model. It owns the state machine (HELD → CONFIRMED → CANCELLED / EXPIRED), the
// guest-quota and seats-xor-cabin invariants, and its own total (computed here so
// the total is always consistent with the captured resources and the discount).
// Cross-instance concerns (no seat double-booking, the optimistic HELD→CONFIRMED
// guard) live in the repository/DB, not here — a single instance cannot see them.
export class Booking extends AggregateRoot {
  private constructor(private readonly props: BookingProps) {
    super();
  }

  static hold(input: HoldInput): Booking {
    if (!Number.isInteger(input.guestCount) || input.guestCount < 0) {
      throw new ValidationError(`Guest count must be a non-negative integer`);
    }
    if (input.guestCount > input.effectiveGuestQuota) {
      throw new ValidationError(
        `Guest count ${input.guestCount} exceeds quota ${input.effectiveGuestQuota}`,
      );
    }

    let seatIds: string[];
    let cabinId: string | null;
    let base: Money;
    if (input.selection.kind === "seats") {
      const seats = input.selection.seats;
      if (seats.length === 0) {
        throw new ValidationError("Provide at least one seat");
      }
      seatIds = seats.map((s) => s.seatId);
      cabinId = null;
      base = seats.reduce((sum, s) => sum.plus(priceForTier(s.tier, input.prices)), Money.ZERO);
    } else {
      seatIds = [];
      cabinId = input.selection.cabinId;
      base = Money.ofCents(input.prices.cabinCents);
    }

    return new Booking({
      id: input.id,
      memberId: input.memberId,
      sessionId: input.sessionId,
      cabinId,
      status: "HELD",
      guestCount: input.guestCount,
      total: base.minusPercent(input.discountPercent),
      seatIds,
      expiresAt: new Date(input.now.getTime() + input.holdTtlSeconds * 1000),
      confirmedAt: null,
      cancelledAt: null,
      createdAt: input.now,
      payment: null,
    });
  }

  static restore(snapshot: BookingSnapshot): Booking {
    return new Booking({
      id: snapshot.id,
      memberId: snapshot.memberId,
      sessionId: snapshot.sessionId,
      cabinId: snapshot.cabinId,
      status: snapshot.status,
      guestCount: snapshot.guestCount,
      total: Money.ofCents(snapshot.totalCents),
      seatIds: [...snapshot.seatIds],
      expiresAt: snapshot.expiresAt,
      confirmedAt: snapshot.confirmedAt,
      cancelledAt: snapshot.cancelledAt,
      createdAt: snapshot.createdAt,
      payment: snapshot.payment
        ? {
            status: snapshot.payment.status,
            amount: Money.ofCents(snapshot.payment.amountCents),
            providerRef: snapshot.payment.providerRef,
          }
        : null,
    });
  }

  // HELD → CONFIRMED on a successful charge. Records BookingConfirmed.
  confirm(now: Date, payment: { amountCents: number; providerRef: string }): void {
    this.assertHoldLive(now, "confirm");
    this.props.status = "CONFIRMED";
    this.props.confirmedAt = now;
    this.props.payment = {
      status: "SUCCEEDED",
      amount: Money.ofCents(payment.amountCents),
      providerRef: payment.providerRef,
    };
    this.record(new BookingConfirmed(this.props.id, this.props.memberId, this.props.sessionId, now));
  }

  // HELD → EXPIRED after a failed charge (records the failed payment).
  failPayment(payment: { amountCents: number; providerRef: string }): void {
    this.assertStatus("HELD", "fail payment on");
    this.props.status = "EXPIRED";
    this.props.payment = {
      status: "FAILED",
      amount: Money.ofCents(payment.amountCents),
      providerRef: payment.providerRef,
    };
  }

  // HELD → EXPIRED when the TTL lapses (the sweep).
  expire(): void {
    this.assertStatus("HELD", "expire");
    this.props.status = "EXPIRED";
  }

  // CONFIRMED → CANCELLED per the refund policy. Returns the
  // refund to settle through the payment gateway; forbidden once the session starts.
  cancel(now: Date, sessionStartsAt: Date, policy: RefundPolicy): Money {
    this.assertStatus("CONFIRMED", "cancel");
    if (now >= sessionStartsAt) {
      throw new ConflictError("Cannot cancel after the session has started");
    }
    const refund = this.computeRefund(now, sessionStartsAt, policy);
    this.props.status = "CANCELLED";
    this.props.cancelledAt = now;
    if (this.props.payment) {
      this.props.payment = { ...this.props.payment, status: "REFUNDED" };
    }
    return refund;
  }

  private computeRefund(now: Date, startsAt: Date, policy: RefundPolicy): Money {
    const hoursBefore = (startsAt.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (hoursBefore >= policy.refundWindowHours) {
      return this.props.total;
    }
    return Money.ofCents(Math.floor((this.props.total.cents * policy.partialRefundPercent) / 100));
  }

  private assertHoldLive(now: Date, action: string): void {
    this.assertStatus("HELD", action);
    if (this.props.expiresAt && this.props.expiresAt <= now) {
      throw new ConflictError("Hold has expired");
    }
  }

  private assertStatus(expected: BookingStatus, action: string): void {
    if (this.props.status !== expected) {
      throw new ConflictError(`Cannot ${action} a ${this.props.status} booking`);
    }
  }

  get id(): string {
    return this.props.id;
  }
  get memberId(): string {
    return this.props.memberId;
  }
  get sessionId(): string {
    return this.props.sessionId;
  }
  get cabinId(): string | null {
    return this.props.cabinId;
  }
  get status(): BookingStatus {
    return this.props.status;
  }
  get guestCount(): number {
    return this.props.guestCount;
  }
  get total(): Money {
    return this.props.total;
  }
  get seatIds(): readonly string[] {
    return this.props.seatIds;
  }
  get expiresAt(): Date | null {
    return this.props.expiresAt;
  }
  get confirmedAt(): Date | null {
    return this.props.confirmedAt;
  }
  get cancelledAt(): Date | null {
    return this.props.cancelledAt;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }

  get payment(): BookingPaymentView | null {
    return this.props.payment
      ? { status: this.props.payment.status, amountCents: this.props.payment.amount.cents }
      : null;
  }

  get paymentProviderRef(): string | null {
    return this.props.payment?.providerRef ?? null;
  }
}

function priceForTier(tier: SeatTier, prices: SessionPrices): Money {
  switch (tier) {
    case "STANDARD":
      return Money.ofCents(prices.standardCents);
    case "RECLINER":
      return Money.ofCents(prices.reclinerCents);
    case "PREMIUM":
      return Money.ofCents(prices.premiumCents);
  }
}
