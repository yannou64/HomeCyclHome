import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import type { LibererPlanningDto } from '../dto/input/liberer-planning.dto';
import type { ApercuLiberationResponseDto } from '../dto/output/apercu-liberation-response.dto';
import {
    PLANNING_REPO,
    type IPlanningRepository,
} from '../repositories/planning.repository.interface';
import { instantDuJour } from '../../../shared/domain/jour-travail';

/** La plage à libérer, en instants UTC : début inclus, fin exclue (RG4). */
export type PlageLiberation = {
    debut: Date;
    // null : option « à partir de ce moment », tous les créneaux à venir (RG5)
    fin: Date | null;
};

/**
 * Contrôles d'une plage à libérer qui dépendent de plusieurs valeurs, de
 * l'heure courante ou de la base (le DTO a déjà refusé ce qui est faux en
 * soi : format, pas de 30 min, 7h00–20h00). Lance l'exception adaptée au
 * premier défaut trouvé, sinon renvoie la plage en instants.
 *
 * Règle du module : écrite ici, exportée pour la libération (US-02), qui
 * refait les mêmes contrôles au moment d'appliquer (écart du 08/12/2026).
 */
export async function verifierPlageLiberation(
    repo: IPlanningRepository,
    technicienId: string,
    saisie: LibererPlanningDto,
): Promise<PlageLiberation> {
    if (!(await repo.technicienExiste(technicienId))) {
        throw new NotFoundException('Technicien introuvable.');
    }

    // Heures d'horloge de Paris → instants UTC (justes aux changements
    // d'heure). On compare ensuite des instants, jamais des jours en UTC.
    const debut = instantDuJour(saisie.dateDebut, saisie.heureDebut);

    // RG2 : on ne libère jamais un créneau déjà commencé ou passé. À 14h10,
    // 14h00 est refusé ; la première heure possible est 14h30.
    if (debut.getTime() < Date.now()) {
        throw new BadRequestException(
            'Le début ne peut pas être dans le passé.',
        );
    }

    // RG5, CA13 : avec l'option, la fin transmise est ignorée, sans contrôle
    let fin: Date | null = null;
    if (!saisie.aPartirDeCeMoment) {
        // RG3, CA10 : sans l'option, la fin (jour et heure) est obligatoire
        if (saisie.dateFin === undefined || saisie.heureFin === undefined) {
            throw new BadRequestException(
                'Saisissez la date et l’heure de fin, ou cochez « à partir de ce moment ».',
            );
        }
        fin = instantDuJour(saisie.dateFin, saisie.heureFin);
        // RG3, CA09 : fin strictement postérieure au début
        if (fin.getTime() <= debut.getTime()) {
            throw new BadRequestException(
                'La fin doit être postérieure au début.',
            );
        }
    }

    return { debut, fin };
}

/**
 * Compte ce que la libération supprimerait. Une plage vide est refusée
 * (RG6), avec un code pour que l'écran réagisse sans comparer de texte.
 * Partagé par l'aperçu et par la libération (US-02).
 */
export async function compterPlageNonVide(
    repo: IPlanningRepository,
    technicienId: string,
    plage: PlageLiberation,
): Promise<ApercuLiberationResponseDto> {
    const compte = await repo.compterPlage(
        technicienId,
        plage.debut,
        plage.fin,
    );
    if (compte.creneaux === 0) {
        throw new BadRequestException({
            message:
                'Aucun créneau du technicien dans cette plage : rien à libérer.',
            code: 'PLAGE_VIDE',
        });
    }
    return {
        creneauxSupprimes: compte.creneaux,
        interventionsTouchees: compte.interventions,
    };
}

/**
 * Aperçu d'une libération (séquence de l'US-01, étapes 13 à 18, et de
 * l'US-02, étapes 2 à 6, réunies par l'écart du 08/12/2026) : valide la
 * plage, puis compte ce qu'elle supprimerait, pour l'avertissement (RG7).
 * N'écrit rien (CA15).
 */
@Injectable()
export class ApercuLiberationUseCase {
    constructor(
        @Inject(PLANNING_REPO) private readonly repo: IPlanningRepository,
    ) {}

    async execute(
        technicienId: string,
        saisie: LibererPlanningDto,
    ): Promise<ApercuLiberationResponseDto> {
        const plage = await verifierPlageLiberation(
            this.repo,
            technicienId,
            saisie,
        );
        return compterPlageNonVide(this.repo, technicienId, plage);
    }
}
