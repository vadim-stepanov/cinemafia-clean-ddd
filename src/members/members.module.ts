import { Module } from "@nestjs/common";
import { EntitlementsPolicy } from "../shared/domain/entitlements.policy";
import { GetMeUseCase } from "./application/get-me.use-case";
import { MemberDirectory, MemberDirectoryService } from "./application/member-directory";
import { MemberLoyalty, MemberLoyaltyService } from "./application/member-loyalty";
import { MemberRepository } from "./domain/member.repository";
import { MembersController } from "./infrastructure/http/members.controller";
import { PrismaMemberRepository } from "./infrastructure/persistence/prisma-member.repository";

// Composition for the members context: bind the domain repository to its Prisma
// adapter (useClass) and build the framework-free use-case/service (useFactory, so
// the application layer stays free of @nestjs/*). EntitlementsPolicy comes from the
// global SharedModule. MemberDirectory is the published cross-context read port,
// exported for siblings (booking) to consume.
@Module({
  controllers: [MembersController],
  providers: [
    { provide: MemberRepository, useClass: PrismaMemberRepository },
    {
      provide: GetMeUseCase,
      useFactory: (members: MemberRepository, policy: EntitlementsPolicy) =>
        new GetMeUseCase(members, policy),
      inject: [MemberRepository, EntitlementsPolicy],
    },
    {
      provide: MemberDirectory,
      useFactory: (members: MemberRepository) => new MemberDirectoryService(members),
      inject: [MemberRepository],
    },
    {
      provide: MemberLoyalty,
      useFactory: (members: MemberRepository) => new MemberLoyaltyService(members),
      inject: [MemberRepository],
    },
  ],
  exports: [MemberDirectory, MemberLoyalty],
})
export class MembersModule {}
