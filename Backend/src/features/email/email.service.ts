import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class EmailService {
    constructor(private readonly mailerService: MailerService) {}

    async sendConfirmationEmail(
        to: string,
        prenom: string,
        token: string,
    ): Promise<void> {
        const confirmUrl = `${process.env.FRONTEND_URL}/confirmer-email?token=${token}`;

        await this.mailerService.sendMail({
            to,
            subject: "Confirme ton inscription — HomeCycl'Home",
            text: `Bonjour ${prenom},\n\nClique sur ce lien pour confirmer ton compte :\n${confirmUrl}\n\nCe lien expire dans 48h.`,
        });
    }

    // Réservation confirmée (US-04) : le rendez-vous, de l'heure de début à
    // la fin arrondie, à l'heure de Paris (fuseau d'exploitation). Jamais le
    // technicien (RG15).
    async sendInterventionConfirmationEmail(
        to: string,
        prenom: string,
        debut: Date,
        fin: Date,
    ): Promise<void> {
        const enParis = { timeZone: 'Europe/Paris' } as const;
        const date = debut.toLocaleDateString('fr-FR', {
            ...enParis,
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
        const heure = (d: Date) =>
            d.toLocaleTimeString('fr-FR', {
                ...enParis,
                hour: '2-digit',
                minute: '2-digit',
            });

        await this.mailerService.sendMail({
            to,
            subject: "Votre intervention est confirmée — HomeCycl'Home",
            text: [
                `Bonjour ${prenom},`,
                ``,
                `Votre intervention est réservée le ${date}, de ${heure(debut)} à ${heure(fin)}.`,
                `Vous retrouvez son détail dans « Mes interventions ».`,
                ``,
                `À bientôt,`,
                `L'équipe HomeCycl'Home`,
            ].join('\n'),
        });
    }
}
