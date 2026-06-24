import { MemberDirectory } from "../../members/application/member-directory";
import { ClubNote } from "../domain/club-note";

export interface ClubNoteResult {
  id: string;
  body: string;
  createdAt: Date;
  authorDisplayName: string;
}

// Resolve each note's author display name through the members port (the
// note→member relation is composed, not joined in the DB — cross-context).
export async function composeClubNoteResults(
  notes: ClubNote[],
  members: MemberDirectory,
): Promise<ClubNoteResult[]> {
  const memberIds = [...new Set(notes.map((note) => note.memberId))];
  const names = await members.getDisplayNames(memberIds);
  const byId = new Map(names.map((entry) => [entry.id, entry.displayName]));
  return notes.map((note) => ({
    id: note.id,
    body: note.body,
    createdAt: note.createdAt,
    authorDisplayName: byId.get(note.memberId) ?? "",
  }));
}
