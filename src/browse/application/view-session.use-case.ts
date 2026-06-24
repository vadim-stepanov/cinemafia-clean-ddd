import { CatalogReads } from "../../catalog/application/catalog-reads";
import { SessionDetail } from "../../catalog/domain/session";
import { SeatAvailability } from "./seat-availability";

// Session detail composed with live seat availability — the value browse adds over
// the raw catalog read.
export type SessionDetailView = SessionDetail & { takenSeatIds: string[] };

// Composition use-case (framework-free): orchestrates catalog's read port and the
// seat-availability port. The only place that knows about both, keeping the
// catalog↔booking leaves acyclic (browse composes above, depending downward).
export class ViewSessionUseCase {
  constructor(
    private readonly catalog: CatalogReads,
    private readonly availability: SeatAvailability,
  ) {}

  async execute(id: string): Promise<SessionDetailView> {
    const detail = await this.catalog.getSessionDetail(id);
    const takenSeatIds = await this.availability.getTakenSeatIds(id);
    return { ...detail, takenSeatIds };
  }
}
