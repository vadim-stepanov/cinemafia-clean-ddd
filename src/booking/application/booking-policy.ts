// Plain config values the booking core needs (hold TTL + refund policy). The
// module reads them from AppConfigService and passes this object in, keeping the
// application layer free of any framework config dependency.
export interface BookingPolicy {
  holdTtlSeconds: number;
  refundWindowHours: number;
  partialRefundPercent: number;
}
