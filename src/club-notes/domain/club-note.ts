import { ValidationError } from "../../shared/domain/errors";

interface ClubNoteProps {
  id: string;
  memberId: string;
  sessionId: string;
  body: string;
  createdAt: Date;
}

// Thin entity (not a heavy aggregate): a members-only note about an attended
// session. It enforces only its own creation invariant (non-empty body); the
// cross-context gates (active membership, a confirmed booking, the session exists)
// are use-case preconditions resolved through neighbours' ports. The author's
// display name is composed separately — the note→member link is cut at the boundary.
export class ClubNote {
  private constructor(private readonly props: ClubNoteProps) {}

  static post(input: { id: string; memberId: string; sessionId: string; body: string; now: Date }): ClubNote {
    const body = input.body.trim();
    if (body.length === 0) {
      throw new ValidationError("Club note body must not be empty");
    }
    return new ClubNote({
      id: input.id,
      memberId: input.memberId,
      sessionId: input.sessionId,
      body,
      createdAt: input.now,
    });
  }

  static restore(props: ClubNoteProps): ClubNote {
    return new ClubNote(props);
  }

  get id(): string {
    return this.props.id;
  }
  get memberId(): string {
    return this.props.memberId;
  }
  get sessionId(): string {
    return this.props.sessionId;
  }
  get body(): string {
    return this.props.body;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
}
