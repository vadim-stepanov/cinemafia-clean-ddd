import { DomainEvent } from "./domain-event";

// Base for aggregate roots. A root is the consistency boundary: all changes go
// through it, and while changing state it records domain events. A use-case pulls
// them after the transaction commits and hands them to the DomainEventDispatcher.
export abstract class AggregateRoot {
  private readonly domainEvents: DomainEvent[] = [];

  protected record(event: DomainEvent): void {
    this.domainEvents.push(event);
  }

  pullDomainEvents(): DomainEvent[] {
    const pulled = [...this.domainEvents];
    this.domainEvents.length = 0;
    return pulled;
  }
}
