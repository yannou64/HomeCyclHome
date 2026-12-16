import { ApiProperty } from '@nestjs/swagger';

/**
 * Le mois en cours, en jours de Paris (RG13). Renvoyé pour que l'écran
 * filtre la liste des interventions sur la même période sans calculer de
 * jour lui-même (RG17).
 */
export class ActiviteMoisPeriodeResponseDto {
    @ApiProperty({ example: '2026-12-01' })
    du!: string;

    @ApiProperty({ example: '2026-12-31' })
    au!: string;
}

/** Les quatre compteurs de l'activité du mois (RG14). */
export class ActiviteMoisCompteursResponseDto {
    @ApiProperty({ description: 'Toutes, quel que soit leur statut' })
    total!: number;

    @ApiProperty({ description: 'Statut Planifiée' })
    planifiees!: number;

    @ApiProperty({ description: 'Réalisées avec une date de clôture' })
    cloturees!: number;

    @ApiProperty({ description: 'Statut Annulée' })
    annulees!: number;
}

/** Chiffre d'affaires du mois, en euros (RG15). */
export class ActiviteMoisChiffreAffairesResponseDto {
    @ApiProperty({
        example: 75,
        description: 'Montants encaissés des Réalisées, clôturées ou non',
    })
    reel!: number;

    @ApiProperty({
        example: 170,
        description: 'Le réel, plus les prix figés des Planifiées',
    })
    previsionnel!: number;
}

/** Un bâton de l'histogramme : un jour du mois, par statut (RG16). */
export class ActiviteMoisJourResponseDto {
    @ApiProperty({ example: '2026-12-01' })
    jour!: string;

    @ApiProperty()
    planifiees!: number;

    @ApiProperty()
    enConflit!: number;

    @ApiProperty()
    realisees!: number;
}

/**
 * Activité et chiffre d'affaires du mois en cours (US-03 « Afficher
 * l'activité et le chiffre d'affaires du mois 2.0 »).
 */
export class ActiviteMoisResponseDto {
    @ApiProperty({ type: ActiviteMoisPeriodeResponseDto })
    mois!: ActiviteMoisPeriodeResponseDto;

    @ApiProperty({
        example: '2026-12-15',
        description:
            "Aujourd'hui, jour du fuseau d'exploitation : le repère de l'histogramme (RG16)",
    })
    aujourdhui!: string;

    @ApiProperty({ type: ActiviteMoisCompteursResponseDto })
    activite!: ActiviteMoisCompteursResponseDto;

    @ApiProperty({ type: ActiviteMoisChiffreAffairesResponseDto })
    chiffreAffaires!: ActiviteMoisChiffreAffairesResponseDto;

    @ApiProperty({
        type: [ActiviteMoisJourResponseDto],
        description: 'Un jour par jour du mois, du 1er au dernier',
    })
    histogramme!: ActiviteMoisJourResponseDto[];
}
