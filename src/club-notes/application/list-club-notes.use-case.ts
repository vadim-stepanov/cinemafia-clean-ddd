import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { ClubNoteRepository } from "../domain/club-note.repository";
import { requireActiveMember, requireSession } from "./club-note-access";
import { ClubNoteResult, composeClubNoteResults } from "./club-note-result";

// Use-case interactor: list a session's club notes (active members only).
export class ListClubNotesUseCase {
  constructor(
    private readonly repo: ClubNoteRepository,
    private readonly members: MemberDirectory,
    private readonly catalog: CatalogReads,
  ) {}

  async execute(userId: string, sessionId: string): Promise<ClubNoteResult[]> {
    await requireActiveMember(this.members, userId);
    await requireSession(this.catalog, sessionId);
    const notes = await this.repo.listBySession(sessionId);
    return composeClubNoteResults(notes, this.members);
  }
}
