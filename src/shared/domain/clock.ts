// Output port for the current time — lets the domain/application read "now" without
// touching the system clock, so time-dependent logic (hold TTL, refund window) is
// deterministic in unit tests. Declared inward; the infrastructure adapter provides it.
export abstract class Clock {
  abstract now(): Date;
}
