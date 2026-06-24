// Framework-free domain errors. The domain throws these (never HttpException); the
// HTTP exception filter maps `kind` → status code at the interface-adapter boundary,
// so the domain and application layers stay ignorant of HTTP.

export type DomainErrorKind =
  | "not_found"
  | "forbidden"
  | "conflict"
  | "validation"
  | "payment_required";

export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly kind = "not_found";
}

export class ForbiddenError extends DomainError {
  readonly kind = "forbidden";
}

export class ConflictError extends DomainError {
  readonly kind = "conflict";
}

export class ValidationError extends DomainError {
  readonly kind = "validation";
}

export class PaymentRequiredError extends DomainError {
  readonly kind = "payment_required";
}
