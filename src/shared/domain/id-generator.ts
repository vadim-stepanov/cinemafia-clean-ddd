// Output port for identity generation. An aggregate owns its identity from
// creation (DDD), so a use-case mints the id before persisting rather than letting
// the database assign it. Declared inward; the infrastructure adapter provides it,
// and tests can substitute a deterministic generator.
export abstract class IdGenerator {
  abstract next(): string;
}
