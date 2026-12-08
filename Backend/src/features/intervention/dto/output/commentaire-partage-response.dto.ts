import { ApiProperty } from '@nestjs/swagger';

/** Le commentaire partagé à jour, après un ajout, pour l'afficher. */
export class CommentairePartageResponseDto {
    @ApiProperty()
    commentairePartage!: string;
}
