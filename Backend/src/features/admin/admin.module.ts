import { Module } from '@nestjs/common';
import { AdminUsersController } from './controllers/admin-users.controller';
import { AdminStatsController } from './controllers/admin-stats.controller';
import { AdminUsersPrismaRepository } from './repositories/admin-users.prisma.repository';
import { AdminStatsPrismaRepository } from './repositories/admin-stats.prisma.repository';
import { CreateUserUseCase } from './use-cases/create-user.use-case';
import { DeleteUserUseCase } from './use-cases/delete-user.use-case';
import { GetUsersUseCase } from './use-cases/get-users.use-case';
import { UpdateUserUseCase } from './use-cases/update-user.use-case';
import { ADMIN_USERS_REPO } from './repositories/admin-users.repository.interface';
import { ADMIN_STATS_REPO } from './repositories/admin-stats.repository.interface';
import { GetAdminStatsUseCase } from './use-cases/get-admin-stats.use-case';
import { GetActiviteMoisUseCase } from './use-cases/get-activite-mois.use-case';
import { InterventionModule } from '../intervention/intervention.module';
import { PlanningModule } from '../planning/planning.module';

@Module({
    // Le tableau de bord reprend les calculs des pages sources (RG10)
    imports: [InterventionModule, PlanningModule],
    controllers: [AdminUsersController, AdminStatsController],
    providers: [
        // --- Utilisateurs ---
        {
            provide: ADMIN_USERS_REPO,
            useClass: AdminUsersPrismaRepository,
        },
        GetUsersUseCase,
        CreateUserUseCase,
        UpdateUserUseCase,
        DeleteUserUseCase,

        // --- Tableau de bord ---
        {
            provide: ADMIN_STATS_REPO,
            useClass: AdminStatsPrismaRepository,
        },
        GetAdminStatsUseCase,
        GetActiviteMoisUseCase,
    ],
})
export class AdminModule {}
