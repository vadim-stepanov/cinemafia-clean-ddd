import { CatalogReads, SessionListFilter } from "../../catalog/application/catalog-reads";
import { SessionSummary } from "../../catalog/domain/session";

// Use-case interactor (framework-free): the public /sessions list. A thin read that
// forwards to catalog's published port — browse owns the read surface (its
// controller) while catalog stays headless below it.
export class ListSessionsUseCase {
  constructor(private readonly catalog: CatalogReads) {}

  execute(filter: SessionListFilter): Promise<SessionSummary[]> {
    return this.catalog.listSessions(filter);
  }
}
