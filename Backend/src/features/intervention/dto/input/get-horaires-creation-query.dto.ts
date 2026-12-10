import { VerifierDemandeCreationDto } from './verifier-demande-creation.dto';

/**
 * Paramètres de la demande des horaires par l'admin : la demande vérifiée à
 * l'US-01 (client, adresse, cycle, forfait), revérifiée ici. La zone n'est
 * jamais reçue : elle se déduit de l'adresse. Les règles de validation sont
 * héritées.
 */
export class GetHorairesCreationQueryDto extends VerifierDemandeCreationDto {}
