import { Global, Module } from "@nestjs/common";
import { EntitlementsPolicy } from "./domain/entitlements.policy";

// Composition for framework-free domain services that are shared across contexts.
// EntitlementsPolicy has no dependencies and no @nestjs/* coupling — it is provided
// via a factory and exported app-wide (members /me and booking both resolve through it).
@Global()
@Module({
  providers: [{ provide: EntitlementsPolicy, useFactory: () => new EntitlementsPolicy() }],
  exports: [EntitlementsPolicy],
})
export class SharedModule {}
