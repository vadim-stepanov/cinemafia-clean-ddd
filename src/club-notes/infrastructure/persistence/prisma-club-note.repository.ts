import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/infrastructure/persistence/prisma.service";
import { ClubNote } from "../../domain/club-note";
import { ClubNoteRepository } from "../../domain/club-note.repository";

@Injectable()
export class PrismaClubNoteRepository extends ClubNoteRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async add(note: ClubNote): Promise<void> {
    await this.prisma.clubNote.create({
      data: {
        id: note.id,
        memberId: note.memberId,
        sessionId: note.sessionId,
        body: note.body,
        createdAt: note.createdAt,
      },
      select: { id: true },
    });
  }

  async listBySession(sessionId: string): Promise<ClubNote[]> {
    const rows = await this.prisma.clubNote.findMany({
      where: { sessionId },
      orderBy: { createdAt: "desc" },
      select: { id: true, memberId: true, sessionId: true, body: true, createdAt: true },
    });
    return rows.map((row) => ClubNote.restore(row));
  }
}
