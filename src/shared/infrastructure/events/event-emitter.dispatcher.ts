import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { DomainEvent, DomainEventDispatcher } from "../../domain/domain-event";

// Infrastructure adapter: bridges the DomainEventDispatcher port to the in-process
// NestJS EventEmitter. A use-case pulls events off an aggregate after the transaction
// commits and dispatches the batch; listeners (loyalty, notifications) subscribe by
// event name.
@Injectable()
export class EventEmitterDomainEventDispatcher extends DomainEventDispatcher {
  constructor(private readonly emitter: EventEmitter2) {
    super();
  }

  dispatch(events: readonly DomainEvent[]): void {
    for (const event of events) {
      this.emitter.emit(event.name, event);
    }
  }
}
