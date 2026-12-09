import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsIn,
    Validate,
    ValidatorConstraint,
    type ValidationArguments,
    type ValidatorConstraintInterface,
} from 'class-validator';

/** Les deux actions du technicien : annuler, ou signaler un problème. */
export const ACTIONS_TECHNICIEN = ['annulation', 'signalement'] as const;
export type ActionTechnicien = (typeof ACTIONS_TECHNICIEN)[number];

/** Longueur maximale du motif (RG3), reprise par le compteur de l'écran. */
export const MOTIF_MAX = 500;

/**
 * Motif de l'annulation ou du signalement (RG3) : obligatoire, 500
 * caractères au plus. Un seul validateur pour un seul message par refus :
 * avec @IsNotEmpty et @MaxLength séparés, un motif absent recevrait aussi
 * le message de longueur (MaxLength refuse tout ce qui n'est pas un texte).
 */
@ValidatorConstraint({ name: 'motifTechnicien' })
class MotifTechnicien implements ValidatorConstraintInterface {
    validate(v: unknown): boolean {
        return this.refus(v) === null;
    }

    defaultMessage(args: ValidationArguments): string {
        return this.refus(args.value) ?? '';
    }

    // Le message du refus, ou null si le motif est valide
    private refus(v: unknown): string | null {
        // Absent, pas un texte, ou vide après le retrait des espaces
        // (Transform ci-dessous) : CA08
        if (typeof v !== 'string' || v === '') {
            return 'Le motif est obligatoire.';
        }
        // CA09 : l'écran arrête la saisie à 500, le serveur ne lui fait
        // pas confiance pour autant
        if (v.length > MOTIF_MAX) {
            return `Le motif ne doit pas dépasser ${MOTIF_MAX} caractères.`;
        }
        return null;
    }
}

/**
 * Annulation ou signalement d'une intervention par son technicien
 * (« (Technicien) Annuler une intervention ou signaler un problème 2.0 »).
 * Un seul corps pour les deux actions : seul le sort des créneaux diffère
 * (RG8, RG9), le motif obéit à la même règle (RG3).
 */
export class MettreInterventionEnConflitDto {
    @ApiProperty({ enum: ACTIONS_TECHNICIEN })
    @IsIn(ACTIONS_TECHNICIEN, {
        message: "L'action doit être une annulation ou un signalement.",
    })
    action!: ActionTechnicien;

    // Espaces retirés avant la validation : un motif fait seulement
    // d'espaces devient vide, donc refusé (écart du 08/12/2026). Le compte
    // des 500 caractères se fait sur le motif nettoyé, celui qui est écrit.
    @ApiProperty({ example: 'Client injoignable, portail fermé.' })
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @Validate(MotifTechnicien)
    motif!: string;
}
