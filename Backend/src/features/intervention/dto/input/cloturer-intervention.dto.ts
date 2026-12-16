import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

/**
 * Corps du bouton « Clôturer » de la fiche (« (Admin) Contrôler le paiement
 * et clôturer une intervention 2.0 », US-02). Aucun montant : le serveur
 * calcule l'écart sur le montant enregistré (RG8).
 */
export class CloturerInterventionDto {
    // Saisie dans la fenêtre que « Clôturer » ouvre en cas d'écart ; exigée
    // par le use case si le montant enregistré diffère du prix figé (RG8).
    // Un texte fait d'espaces compte comme vide.
    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    justification?: string;
}
