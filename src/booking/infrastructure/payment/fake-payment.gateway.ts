import { Injectable } from "@nestjs/common";
import { AppConfigService } from "../../../shared/infrastructure/config/config.service";
import { PaymentGateway, PaymentResult, RefundResult } from "../../application/payment-gateway";

/**
 * Demo-boundary: emulated payment gateway behind the PaymentGateway port.
 * Simulates latency and a configurable failure rate, and is idempotent by key (a
 * settled charge is never re-charged). Swappable for a real PSP adapter by a DI
 * rebind — the booking core is unaffected.
 */
@Injectable()
export class FakePaymentGateway extends PaymentGateway {
  private readonly settled = new Map<string, PaymentResult>();

  constructor(private readonly config: AppConfigService) {
    super();
  }

  async charge(bookingId: string, _amountCents: number): Promise<PaymentResult> {
    const prior = this.settled.get(bookingId);
    if (prior?.outcome === "SUCCEEDED") {
      return prior;
    }

    await this.simulateLatency();
    const failed = Math.random() < this.config.paymentFailureRate;
    const result: PaymentResult = {
      outcome: failed ? "FAILED" : "SUCCEEDED",
      providerRef: `pay_${bookingId}`,
    };
    this.settled.set(bookingId, result);
    return result;
  }

  async refund(bookingId: string, _amountCents: number): Promise<RefundResult> {
    await this.simulateLatency();
    return { providerRef: `rfnd_${bookingId}` };
  }

  private simulateLatency(): Promise<void> {
    const ms = this.config.paymentLatencyMs;
    return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
  }
}
