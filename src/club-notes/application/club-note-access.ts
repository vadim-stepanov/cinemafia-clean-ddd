import { CatalogReads } from "../../catalog/application/catalog-reads";
import { MemberDirectory } from "../../members/application/member-directory";
import { ForbiddenError, NotFoundError } from "../../shared/domain/errors";

// Shared club-notes preconditions. Active membership (403) gates both read and
// post; session existence (404) is checked through catalog. The note→member and
// note→session links are cut at the boundary, so these go through published ports.
export async function requireActiveMember(
  members: MemberDirectory,
  userId: string,
): Promise<string> {
  const member = await members.findForBooking(userId);
  if (!member || member.membership?.status !== "ACTIVE") {
    throw new ForbiddenError("Club Notes are members-only (active membership required)");
  }
  return member.id;
}

export async function requireSession(catalog: CatalogReads, sessionId: string): Promise<void> {
  if (!(await catalog.sessionExists(sessionId))) {
    throw new NotFoundError(`Session ${sessionId} not found`);
  }
}
