import { Body, Controller, Get, HttpCode, Param, Post, SerializeOptions } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from "@nestjs/swagger";
import { CurrentUserId } from "../../../shared/infrastructure/auth/current-user.decorator";
import { ClubNoteResult } from "../../application/club-note-result";
import { ListClubNotesUseCase } from "../../application/list-club-notes.use-case";
import { PostClubNoteUseCase } from "../../application/post-club-note.use-case";
import { ClubNoteResponseDto } from "./club-note.dto";
import { CreateClubNoteDto } from "./create-club-note.dto";

// Interface adapter for the members-only notes surface (requires identity).
@ApiTags("club-notes")
@ApiBearerAuth()
@ApiSecurity("X-User-Id")
@SerializeOptions({ type: ClubNoteResponseDto, excludeExtraneousValues: true })
@Controller("sessions/:sessionId/notes")
export class ClubNotesController {
  constructor(
    private readonly listNotes: ListClubNotesUseCase,
    private readonly postNote: PostClubNoteUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: ClubNoteResponseDto, isArray: true })
  @ApiForbiddenResponse({ description: "Active membership (and a booking, to post) required." })
  async list(
    @CurrentUserId() userId: string,
    @Param("sessionId") sessionId: string,
  ): Promise<ClubNoteResponseDto[]> {
    const results = await this.listNotes.execute(userId, sessionId);
    return results.map(toDto);
  }

  @Post()
  @HttpCode(201)
  @ApiCreatedResponse({ type: ClubNoteResponseDto })
  @ApiForbiddenResponse({ description: "Active membership (and a booking, to post) required." })
  async create(
    @CurrentUserId() userId: string,
    @Param("sessionId") sessionId: string,
    @Body() dto: CreateClubNoteDto,
  ): Promise<ClubNoteResponseDto> {
    return toDto(await this.postNote.execute(userId, sessionId, dto.body));
  }
}

function toDto(result: ClubNoteResult): ClubNoteResponseDto {
  return {
    id: result.id,
    body: result.body,
    createdAt: result.createdAt,
    member: { displayName: result.authorDisplayName },
  };
}
