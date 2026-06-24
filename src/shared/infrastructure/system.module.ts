import { Global, Module } from "@nestjs/common";
import { Clock } from "../domain/clock";
import { DomainEventDispatcher } from "../domain/domain-event";
import { IdGenerator } from "../domain/id-generator";
import { EventEmitterDomainEventDispatcher } from "./events/event-emitter.dispatcher";
import { CryptoIdGenerator } from "./identity/crypto-id-generator";
import { SystemClock } from "./time/system-clock";

// Cross-cutting infrastructure adapters bound to their domain output ports,
// available app-wide.
@Global()
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: CryptoIdGenerator },
    { provide: DomainEventDispatcher, useClass: EventEmitterDomainEventDispatcher },
  ],
  exports: [Clock, IdGenerator, DomainEventDispatcher],
})
export class SystemModule {}
