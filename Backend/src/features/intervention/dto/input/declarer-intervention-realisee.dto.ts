import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsIn,
    IsOptional,
    IsString,
    Validate,
    ValidatorConstraint,
    type ValidationArguments,
    type ValidatorConstraintInterface,
} from 'class-validator';
import {
    MODES_PAIEMENT,
    type ModePaiement,
} from '../../../../shared/domain/paiement';

// Une valeur « absente » : non envoyée, null ou chaîne vide
const estAbsent = (v: unknown) => v === undefined || v === null || v === '';

/**
 * Montant encaissé (RG4) : obligatoire, zéro accepté, jamais négatif, deux
 * décimales au plus. Un seul validateur, pour un seul message précis par
 * refus (CA11) : avec des décorateurs séparés, un montant absent recevrait
 * à la fois « obligatoire » et « négatif ».
 */
@ValidatorConstraint({ name: 'montantEncaisse' })
class MontantEncaisse implements ValidatorConstraintInterface {
    validate(v: unknown): boolean {
        return this.refus(v) === null;
    }

    defaultMessage(args: ValidationArguments): string {
        return this.refus(args.value) ?? '';
    }

    // Le message du refus, ou null si le montant est valide. L'ordre donne
    // le message le plus utile : absent, puis pas un nombre, puis négatif.
    private refus(v: unknown): string | null {
        if (estAbsent(v)) return 'Le montant encaissé est obligatoire.';
        // Deux décimales au plus : 72,50 est accepté, 72,505 non. Le
        // centime se compare après arrondi, pour ne pas être trompé par
        // la représentation binaire des nombres (0,1 + 0,2…)
        if (
            typeof v !== 'number' ||
            !Number.isFinite(v) ||
            Math.abs(v * 100 - Math.round(v * 100)) > 1e-9
        ) {
            return 'Le montant encaissé est un nombre, au centime près.';
        }
        if (v < 0) return 'Le montant encaissé ne peut pas être négatif.';
        return null;
    }
}

/**
 * Déclaration d'une intervention réalisée par son technicien (« (Technicien)
 * Déclarer une intervention réalisée 2.0 »). Le même corps sert à la
 * vérification de la saisie (US-01, sans écriture) et à la déclaration
 * (US-02) : la saisie confirmée est exactement celle qui a été vérifiée.
 * Pas de date d'encaissement : elle est automatique (RG6).
 */
export class DeclarerInterventionRealiseeDto {
    // Saisi avec une virgule à l'écran (RG4) : la page envoie un nombre
    @ApiProperty({ example: 59 })
    @Validate(MontantEncaisse)
    montant!: number;

    // Un seul décorateur, un message selon le cas (CA12)
    @ApiProperty({ enum: MODES_PAIEMENT })
    @IsIn(MODES_PAIEMENT, {
        message: ({ value }: ValidationArguments) =>
            estAbsent(value)
                ? 'Le mode de paiement est obligatoire.'
                : 'Le mode de paiement est inconnu.',
    })
    mode!: ModePaiement;

    // Facultatif (RG13). Espaces retirés : un commentaire fait seulement
    // d'espaces est traité comme absent par le use case.
    @ApiPropertyOptional({ example: 'Pneu arrière changé en plus.' })
    @IsOptional()
    @Transform(({ value }: { value: unknown }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    @IsString()
    commentaire?: string;
}
