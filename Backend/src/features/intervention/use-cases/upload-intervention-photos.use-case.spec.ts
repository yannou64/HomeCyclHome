import { BadRequestException } from '@nestjs/common';
import { UploadInterventionPhotosUseCase } from './upload-intervention-photos.use-case';
import type { IInterventionsRepository } from '../repositories/interventions.repository.interface';

// Limite de 5 photos en cumul (RG10), repository et stockage simulés. Les
// droits d'accès, le statut, les formats et le tout ou rien sont testés sur
// PostgreSQL : test/ajouter-photos.e2e-spec.ts.

const CLIENT = 'client-1';

// Une photo envoyée (le contenu importe peu ici)
const photo = {
    originalname: 'velo.jpg',
    mimetype: 'image/jpeg',
    buffer: Buffer.from('x'),
} as Express.Multer.File;

describe('US-02 Ajouter des photos à une intervention 2.0', () => {
    let repo: { trouverEtatPhotos: jest.Mock; createPhotos: jest.Mock };
    let stockage: { uploadFile: jest.Mock; deleteFile: jest.Mock };
    let useCase: UploadInterventionPhotosUseCase;

    beforeEach(() => {
        // Intervention Planifiée du client, qui a déjà 3 photos
        repo = {
            trouverEtatPhotos: jest.fn().mockResolvedValue({
                clientId: CLIENT,
                statut: 'Planifiee',
                nbPhotos: 3,
            }),
            createPhotos: jest.fn().mockResolvedValue(undefined),
        };
        let n = 0;
        stockage = {
            uploadFile: jest.fn().mockImplementation(() => {
                n += 1;
                return Promise.resolve({
                    url: `https://s3/p${n}`,
                    cle: `p${n}`,
                });
            }),
            deleteFile: jest.fn().mockResolvedValue(undefined),
        };
        useCase = new UploadInterventionPhotosUseCase(
            repo as unknown as IInterventionsRepository,
            stockage,
        );
    });

    it('CA06 — 3 photos déjà jointes et 2 envoyées : elles sont acceptées, total 5 [RG10]', async () => {
        const resultat = await useCase.execute('int-1', CLIENT, [photo, photo]);

        expect(resultat).toEqual({
            count: 2,
            urls: ['https://s3/p1', 'https://s3/p2'],
        });
        expect(repo.createPhotos).toHaveBeenCalledWith(
            'int-1',
            [
                { urlS3: 'https://s3/p1', cleS3: 'p1' },
                { urlS3: 'https://s3/p2', cleS3: 'p2' },
            ],
            'client',
        );
    });

    it('CA07 — 3 photos déjà jointes et 3 envoyées : tout l’envoi est refusé, avec un message indiquant qu’il peut encore en ajouter 2 [RG10]', async () => {
        const refus = useCase.execute('int-1', CLIENT, [photo, photo, photo]);

        await expect(refus).rejects.toThrow(BadRequestException);
        await expect(refus).rejects.toThrow(/encore en ajouter 2/);
        // Refusé en entier : rien n'est déposé ni enregistré
        expect(stockage.uploadFile).not.toHaveBeenCalled();
        expect(repo.createPhotos).not.toHaveBeenCalled();
    });
});
