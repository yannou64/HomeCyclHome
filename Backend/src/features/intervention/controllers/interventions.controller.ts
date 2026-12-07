import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Req,
    UploadedFiles,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import {
    ApiBody,
    ApiConsumes,
    ApiCookieAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { GetClientInterventionsUseCase } from '../use-cases/get-client-interventions.use-case';
import { UploadInterventionPhotosUseCase } from '../use-cases/upload-intervention-photos.use-case';
import { GetLimiteInterventionsUseCase } from '../use-cases/get-limite-interventions.use-case';
import { LimiteInterventionsResponseDto } from '../dto/output/limite-interventions-response.dto';
import { ConfirmerReservationUseCase } from '../use-cases/confirmer-reservation.use-case';
import { GetClientInterventionDetailUseCase } from '../use-cases/get-client-intervention-detail.use-case';
import { InterventionClientDetailResponseDto } from '../dto/output/intervention-client-detail-response.dto';
import { AnnulerInterventionUseCase } from '../use-cases/annuler-intervention.use-case';
import { InterventionAnnuleeResponseDto } from '../dto/output/intervention-annulee-response.dto';
import { CreateInterventionDto } from '../dto/input/create-intervention.dto';
import { InterventionReserveeResponseDto } from '../dto/output/intervention-reservee-response.dto';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 30 * 1024 * 1024; // 30 Mo

@ApiTags('Interventions')
@ApiCookieAuth('access_token')
@Controller('interventions')
@UseGuards(JwtAuthGuard)
export class InterventionsController {
    constructor(
        private readonly getClientInterventionsUseCase: GetClientInterventionsUseCase,
        private readonly uploadInterventionPhotosUseCase: UploadInterventionPhotosUseCase,
        private readonly getLimiteInterventionsUseCase: GetLimiteInterventionsUseCase,
        private readonly confirmerReservationUseCase: ConfirmerReservationUseCase,
        private readonly getClientInterventionDetailUseCase: GetClientInterventionDetailUseCase,
        private readonly annulerInterventionUseCase: AnnulerInterventionUseCase,
    ) {}

    @ApiOkResponse({ description: 'Liste des interventions du client' })
    @Get()
    getMyInterventions(@Req() req: Request) {
        const { userId } = req.user as { userId: string };
        return this.getClientInterventionsUseCase.execute(userId);
    }

    // Confirmation de la réservation (US-04). Session obligatoire (guard du
    // controller, RG1) : le client est celui de la session, jamais du corps.
    @ApiOperation({
        summary:
            'Confirme une réservation : rejoue les règles, attribue le technicien, écrit l’intervention et ses créneaux',
    })
    @ApiCreatedResponse({ type: InterventionReserveeResponseDto })
    @Post()
    confirmer(
        @Req() req: Request,
        @Body() dto: CreateInterventionDto,
    ): Promise<InterventionReserveeResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.confirmerReservationUseCase.execute(userId, dto);
    }

    // Session obligatoire (guard du controller) : le tunnel ne contrôle à
    // son entrée que le client connecté (US-01, CA07). Déclarée avant toute
    // route « :id » pour ne jamais être prise pour un identifiant.
    @ApiOperation({
        summary: 'Interventions Planifiées du client et limite de réservation',
    })
    @ApiOkResponse({ type: LimiteInterventionsResponseDto })
    @Get('limite')
    getLimite(@Req() req: Request): Promise<LimiteInterventionsResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.getLimiteInterventionsUseCase.execute(userId);
    }

    // Détail d'une intervention du client (US-01 de « Suivre et annuler »).
    // Déclarée après « limite » : ce mot n'est jamais pris pour un id.
    @ApiOperation({ summary: 'Détail d’une de mes interventions' })
    @ApiOkResponse({ type: InterventionClientDetailResponseDto })
    @Get(':id')
    getDetail(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ): Promise<InterventionClientDetailResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.getClientInterventionDetailUseCase.execute(id, userId);
    }

    // Annulation par le client (US-03). Le dialogue de confirmation est à
    // l'écran (CA07) : la requête n'arrive qu'une fois l'annulation confirmée.
    @ApiOperation({ summary: 'Annule une de mes interventions' })
    @ApiOkResponse({ type: InterventionAnnuleeResponseDto })
    @Patch(':id/annuler')
    annuler(
        @Req() req: Request,
        @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    ): Promise<InterventionAnnuleeResponseDto> {
        const { userId } = req.user as { userId: string };
        return this.annulerInterventionUseCase.execute(id, userId);
    }

    @ApiOperation({
        summary:
            "Upload jusqu'à 5 photos (JPEG/PNG/WebP, 30 Mo max) vers AWS S3",
    })
    @ApiCreatedResponse({ description: 'Photos uploadées vers S3' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                photos: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                },
            },
        },
    })
    @Post(':id/photos')
    @UseInterceptors(
        FilesInterceptor('photos', 5, {
            limits: { fileSize: MAX_FILE_SIZE_BYTES },
            fileFilter: (_req, file, cb) => {
                if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(
                        new BadRequestException(
                            `Type de fichier non autorisé : ${file.mimetype}. Formats acceptés : JPEG, PNG, WebP.`,
                        ),
                        false,
                    );
                }
            },
        }),
    )
    uploadPhotos(
        @Req() req: Request,
        @Param('id') interventionId: string,
        @UploadedFiles() files: Express.Multer.File[],
    ) {
        const { userId } = req.user as { userId: string };
        return this.uploadInterventionPhotosUseCase.execute(
            interventionId,
            userId,
            files ?? [],
        );
    }
}
