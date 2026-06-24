import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../shared/infrastructure/persistence/prisma.service";
import { Member } from "../../domain/member";
import { MemberRepository } from "../../domain/member.repository";
import { memberSelect, toMember } from "./member.mapper";

// Repository adapter: implements the domain MemberRepository over Prisma and maps
// the row into the Member aggregate at the boundary.
@Injectable()
export class PrismaMemberRepository extends MemberRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findByUserId(userId: string): Promise<Member | null> {
    const row = await this.prisma.member.findUnique({
      where: { userId },
      select: memberSelect,
    });
    return row ? toMember(row) : null;
  }

  async incrementLoyaltyDegree(memberId: string, by: number): Promise<void> {
    await this.prisma.member.update({
      where: { id: memberId },
      data: { loyaltyDegree: { increment: by } },
    });
  }

  findDisplayNamesByIds(ids: string[]): Promise<{ id: string; displayName: string }[]> {
    return this.prisma.member.findMany({
      where: { id: { in: ids } },
      select: { id: true, displayName: true },
    });
  }
}
