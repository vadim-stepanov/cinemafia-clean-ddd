export type PaymentOutcome = "SUCCEEDED" | "FAILED";

export interface PaymentResult {
  outcome: PaymentOutcome;
  providerRef: string;
}

export interface RefundResult {
  providerRef: string;
}

// Output port for the emulated payment gateway. A booking-owned port (not a sibling
// context) because it abstracts swappable infrastructure: the fake adapter and a
// real PSP adapter are interchangeable by a DI rebind, the core unchanged.
export abstract class PaymentGateway {
  abstract charge(bookingId: string, amountCents: number): Promise<PaymentResult>;
  abstract refund(bookingId: string, amountCents: number): Promise<RefundResult>;
}
