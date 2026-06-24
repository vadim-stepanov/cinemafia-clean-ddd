import { HasConfirmedBookingUseCase } from "../../booking/application/has-confirmed-booking.use-case";
import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { Clock } from "../../shared/domain/clock";
import { ForbiddenError } from "../../shared/domain/errors";
import { IdGenerator } from "../../shared/domain/id-generator";
import { ClubNote } from "../domain/club-note";
import { ClubNoteRepository } from "../domain/club-note.repository";
import { requireActiveMember, requireSession } from "./club-note-access";
import { ClubNoteResult, composeClubNoteResults } from "./club-note-result";

// Use-case interactor: post a note about an attended session. Requires active
// membership and a confirmed booking for the session (both 403). Cross-context
// checks go through published ports (members, catalog, booking).
export class PostClubNoteUseCase {
  constructor(
    private readonly repo: ClubNoteRepository,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
    private readonly bookings: HasConfirmedBookingUseCase,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(userId: string, sessionId: string, body: string): Promise<ClubNoteResult> {
    const memberId = await requireActiveMember(this.members, userId);
    await requireSession(this.catalog, sessionId);
    if (!(await this.bookings.execute(memberId, sessionId))) {
      throw new ForbiddenError("You can only note sessions you have a confirmed booking for");
    }

    const note = ClubNote.post({
      id: this.ids.next(),
      memberId,
      sessionId,
      body,
      now: this.clock.now(),
    });
    await this.repo.add(note);
    return (await composeClubNoteResults([note], this.members))[0];
  }
}
