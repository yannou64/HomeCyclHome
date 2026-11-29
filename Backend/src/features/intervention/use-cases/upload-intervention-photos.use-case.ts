import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Inject,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';
import { StorageService } from '../../../shared/storage/storage.service';

/** RG10 : cinq photos au plus par intervention, en cumul. */
const MAX_PHOTOS = 5;

/**
 * Ajout de photos par le client (US-02 « Ajouter des photos à une
 * intervention 2.0 »). Les formats (JPEG, PNG, WebP) et la taille (30 Mo) sont
 * filtrés avant, par l'intercepteur de la route (CA08).
 */
@Injectable()
export class UploadInterventionPhotosUseCase {
    private readonly logger = new Logger(UploadInterventionPhotosUseCase.name);

    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
        @Inject(StorageService)
        private readonly storage: Pick<
            StorageService,
            'uploadFile' | 'deleteFile'
        >,
    ) {}

    async execute(
        interventionId: string,
        clientId: string,
        files: Express.Multer.File[],
    ): Promise<{ count: number; urls: string[] }> {
        // RG1 (CA02) : inexistante → introuvable ; d'un autre client → refusée
        const etat = await this.repo.trouverEtatPhotos(interventionId);
        if (!etat) throw new NotFoundException('Intervention introuvable.');
        if (etat.clientId !== clientId) {
            throw new ForbiddenException(
                "Vous n'avez pas accès à cette intervention.",
            );
        }

        // RG10 (CA05) : seulement tant que l'intervention est Planifiée
        if (etat.statut !== 'Planifiee') {
            throw new ConflictException(
                'Les photos ne peuvent être ajoutées qu’à une intervention planifiée.',
            );
        }

        // RG10 (CA06, CA07) : la limite porte sur le cumul ; un envoi qui la
        // dépasse est refusé en entier, avant tout dépôt
        const reste = MAX_PHOTOS - etat.nbPhotos;
        if (files.length > reste) {
            throw new BadRequestException(
                `Une intervention compte ${MAX_PHOTOS} photos au plus : vous pouvez encore en ajouter ${reste}.`,
            );
        }

        // CA10 : tout ou rien. Les dépôts sont faits tous ensemble ; si l'un
        // échoue, ou si l'enregistrement échoue, rien n'est enregistré en base
        // et les fichiers déjà déposés sont supprimés (écart du 29/11/2026,
        // option A).
        const folder = `interventions/${interventionId}`;
        const depots = await Promise.allSettled(
            files.map((file) => this.storage.uploadFile(file, folder)),
        );
        const reussis = depots
            .filter((d) => d.status === 'fulfilled')
            .map((d) => d.value);

        if (reussis.length < files.length) {
            await this.supprimerAuMieux(reussis.map((r) => r.cle));
            throw new InternalServerErrorException(
                'L’envoi des photos a échoué : aucune photo n’a été ajoutée.',
            );
        }

        try {
            // Une seule requête INSERT : les photos sont enregistrées ensemble
            await this.repo.createPhotos(
                interventionId,
                reussis.map((u) => ({ urlS3: u.url, cleS3: u.cle })),
                'client',
            );
        } catch (err) {
            await this.supprimerAuMieux(reussis.map((r) => r.cle));
            throw err;
        }

        return { count: reussis.length, urls: reussis.map((u) => u.url) };
    }

    // « Au mieux » : un fichier qui ne se supprime pas reste orphelin sur S3,
    // c'est tracé, mais cela ne change pas la réponse au client
    private async supprimerAuMieux(cles: string[]): Promise<void> {
        const resultats = await Promise.allSettled(
            cles.map((cle) => this.storage.deleteFile(cle)),
        );
        resultats.forEach((r, k) => {
            if (r.status === 'rejected') {
                this.logger.warn(
                    `Photo orpheline sur S3, non supprimée : ${cles[k]} (${String(r.reason)})`,
                );
            }
        });
    }
}
