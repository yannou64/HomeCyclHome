import type { Server } from 'http';
import request from 'supertest';
import {
    creerApplicationDeTest,
    ApplicationDeTest,
} from './helpers/application';
import { viderLaBase } from './helpers/base';
import { creerIntervention, creerUtilisateur } from './helpers/fabriques';
import { seConnecter } from './helpers/connexion';
import type { StatutIntervention } from '../src/generated/prisma/enums';

// Ajout de photos par le client, sur PostgreSQL : droits d'accès, statut,
// formats et tout ou rien. Le stockage S3 est remplacé par un faux (t.stockage).
// La limite de 5 en cumul est testée en unitaire :
// upload-intervention-photos.use-case.spec.ts.

const JPEG = { filename: 'velo.jpg', contentType: 'image/jpeg' };

describe('US-02 Ajouter des photos à une intervention 2.0', () => {
    let t: ApplicationDeTest;
    let serveur: Server;

    beforeAll(async () => {
        t = await creerApplicationDeTest();
        serveur = t.app.getHttpServer() as Server;
    });

    beforeEach(async () => {
        await viderLaBase(t.prisma);
        t.stockage.uploadFile.mockClear();
        t.stockage.deleteFile.mockClear();
    });

    afterAll(async () => {
        await t.app.close();
    });

    // Un client connecté et son intervention, au statut donné
    async function preparer(statut: StatutIntervention = 'Planifiee') {
        const client = await creerUtilisateur(t.prisma, 'client');
        const cookies = await seConnecter(t.app, client);
        const i = await creerIntervention(t.prisma, {
            clientId: client.id,
            statut,
        });
        return { cookies, interventionId: i.id };
    }

    const envoyer = (cookies: string[], id: string, nb = 1) => {
        let r = request(serveur)
            .post(`/api/interventions/${id}/photos`)
            .set('Cookie', cookies);
        for (let k = 0; k < nb; k++) {
            r = r.attach('photos', Buffer.from(`photo ${k}`), JPEG);
        }
        return r;
    };

    const photos = (interventionId: string) =>
        t.prisma.photo.findMany({ where: { intervention_id: interventionId } });

    it('CA01 — l’envoi d’un visiteur non connecté est refusé [RG1]', async () => {
        const c = await preparer();

        await request(serveur)
            .post(`/api/interventions/${c.interventionId}/photos`)
            .attach('photos', Buffer.from('photo'), JPEG)
            .expect(401);

        expect(await photos(c.interventionId)).toHaveLength(0);
    });

    it('CA02 — l’envoi sur l’intervention d’un autre client est refusé ; une intervention inexistante renvoie « introuvable » [RG1]', async () => {
        const c = await preparer();
        const autre = await creerUtilisateur(t.prisma, 'client');
        const cookiesAutre = await seConnecter(t.app, autre);

        await envoyer(cookiesAutre, c.interventionId).expect(403);
        await envoyer(
            cookiesAutre,
            '00000000-0000-4000-8000-000000000000',
        ).expect(404);

        expect(await photos(c.interventionId)).toHaveLength(0);
        expect(t.stockage.uploadFile).not.toHaveBeenCalled();
    });

    it('CA03 — une photo envoyée sur une intervention Planifiée du client est ajoutée [RG10]', async () => {
        const c = await preparer();

        const reponse = await envoyer(c.cookies, c.interventionId).expect(201);

        expect(reponse.body).toEqual({
            count: 1,
            urls: ['https://s3.test/interventions/test/photo-1.jpg'],
        });
        const enregistrees = await photos(c.interventionId);
        expect(enregistrees).toHaveLength(1);
        expect(enregistrees[0]).toMatchObject({
            contexte: 'client',
            cle_s3: 'interventions/test/photo-1.jpg',
        });
    });

    it('CA05 — une photo envoyée directement sur une intervention En conflit, Réalisée ou Annulée est refusée [RG10]', async () => {
        for (const statut of ['EnConflit', 'Realisee', 'Annulee'] as const) {
            const c = await preparer(statut);

            await envoyer(c.cookies, c.interventionId).expect(409);

            expect(await photos(c.interventionId)).toHaveLength(0);
        }
        expect(t.stockage.uploadFile).not.toHaveBeenCalled();
    });

    it('CA08 — une photo hors des formats ou de la taille déjà en place est refusée [RG10]', async () => {
        const c = await preparer();
        const url = `/api/interventions/${c.interventionId}/photos`;

        // Format : JPEG, PNG ou WebP seulement
        await request(serveur)
            .post(url)
            .set('Cookie', c.cookies)
            .attach('photos', Buffer.from('GIF89a'), {
                filename: 'velo.gif',
                contentType: 'image/gif',
            })
            .expect(400);
        // Taille : 30 Mo au plus par photo
        await request(serveur)
            .post(url)
            .set('Cookie', c.cookies)
            .attach('photos', Buffer.alloc(30 * 1024 * 1024 + 1), JPEG)
            .expect(413);

        expect(await photos(c.interventionId)).toHaveLength(0);
        expect(t.stockage.uploadFile).not.toHaveBeenCalled();
    });

    it('CA10 — un envoi qui échoue en cours de route n’enregistre aucune photo : c’est tout ou rien [RG10]', async () => {
        const c = await preparer();
        // Le 2ᵉ dépôt sur S3 échoue ; le 1ᵉʳ a réussi
        t.stockage.uploadFile
            .mockResolvedValueOnce({
                url: 'https://s3.test/deposee.jpg',
                cle: 'interventions/test/deposee.jpg',
            })
            .mockRejectedValueOnce(new Error('S3 indisponible'));

        await envoyer(c.cookies, c.interventionId, 2).expect(500);

        expect(await photos(c.interventionId)).toHaveLength(0);
        // Écart du 29/11/2026, option A : le fichier déjà déposé est supprimé
        expect(t.stockage.deleteFile).toHaveBeenCalledWith(
            'interventions/test/deposee.jpg',
        );
    });
});
