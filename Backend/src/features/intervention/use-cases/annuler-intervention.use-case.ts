import {
    ConflictException,
    ForbiddenException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { entreeCommentaire } from '../../../shared/domain/commentaire-partage';
import type { StatutIntervention } from '../../../generated/prisma/enums';
import type { InterventionAnnuleeResponseDto } from '../dto/output/intervention-annulee-response.dto';
import {
    INTERVENTIONS_REPO,
    type IInterventionsRepository,
} from '../repositories/interventions.repository.interface';

/**
 * RG5 : pourquoi le client ne peut pas annuler, ou null s'il le peut. Seules
 * une Planifiée et une En conflit s'annulent ; une Planifiée déjà commencée
 * pourrait avoir été faite, seul l'admin peut alors l'annuler. Aucun délai de
 * prévenance sinon, et aucune limite d'heure pour une En conflit.
 */
export function motifDeRefus(
    statut: StatutIntervention,
    datePrevue: Date,
    maintenant: Date,
): { message: string; code: 'NON_ANNULABLE' | 'HEURE_PASSEE' } | null {
    if (statut !== 'Planifiee' && statut !== 'EnConflit') {
        return {
            message: 'Cette intervention ne peut plus être annulée.',
            code: 'NON_ANNULABLE',
        };
    }
    if (
        statut === 'Planifiee' &&
        datePrevue.getTime() <= maintenant.getTime()
    ) {
        return {
            message:
                'Cette intervention a déjà commencé : merci de nous contacter pour l’annuler.',
            code: 'HEURE_PASSEE',
        };
    }
    return null;
}

/**
 * Annulation d'une intervention par son client (US-03 « Annuler une
 * intervention 2.0 »). La confirmation est demandée par l'écran (CA07) : le
 * serveur ne reçoit la demande qu'une fois confirmée.
 */
@Injectable()
export class AnnulerInterventionUseCase {
    constructor(
        @Inject(INTERVENTIONS_REPO)
        private readonly repo: IInterventionsRepository,
    ) {}

    async execute(
        interventionId: string,
        clientId: string,
    ): Promise<InterventionAnnuleeResponseDto> {
        // RG1 (CA02) : inexistante → introuvable ; d'un autre client → refusée
        const i = await this.repo.trouverInterventionAAnnuler(interventionId);
        if (!i) throw new NotFoundException('Intervention introuvable.');
        if (i.clientId !== clientId) {
            throw new ForbiddenException(
                "Vous n'avez pas accès à cette intervention.",
            );
        }

        // RG5 (CA03, CA04, CA06) : même règle que le champ « annulable » du
        // détail, écrite une seule fois
        const maintenant = new Date();
        const refus = motifDeRefus(i.statut, i.datePrevue, maintenant);
        if (refus) throw new ConflictException(refus);

        // RG7, RG8 : une transaction, conditionnée au statut lu (CA15)
        const { ok } = await this.repo.annulerIntervention({
            interventionId,
            statutAttendu: i.statut,
            entreeCommentaire: entreeCommentaire(
                maintenant,
                'Système',
                'Intervention annulée par le client.',
            ),
        });
        if (!ok) {
            throw new ConflictException({
                message:
                    'Cette intervention vient de changer : rechargez la page pour voir son état.',
                code: 'STATUT_MODIFIE',
            });
        }
        return { id: interventionId, statut: 'Annulee' };
    }
}
