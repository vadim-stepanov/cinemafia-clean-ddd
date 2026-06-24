import { ClubNote } from "./club-note";

// Repository interface — the domain abstraction over club notes.
export abstract class ClubNoteRepository {
  abstract add(note: ClubNote): Promise<void>;
  abstract listBySession(sessionId: string): Promise<ClubNote[]>;
}
