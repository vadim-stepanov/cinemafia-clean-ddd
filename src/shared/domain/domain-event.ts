// Domain events as first-class objects. Aggregates record events while changing
// state; a use-case pulls them after the transaction commits
// (`aggregate.pullDomainEvents()`) and hands them to the DomainEventDispatcher, whose
// infrastructure adapter bridges to the in-process event bus.

export interface DomainEvent {
  readonly name: string;
  readonly occurredAt: Date;
}

// Output port. Declared inward (domain); the infrastructure adapter implements it.
export abstract class DomainEventDispatcher {
  abstract dispatch(events: readonly DomainEvent[]): void;
}
