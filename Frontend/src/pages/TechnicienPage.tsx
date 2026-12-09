import { EspaceTechnicien } from '../features/technicien/components/EspaceTechnicien/EspaceTechnicien';
import { MesInterventionsTechnicien } from '../features/technicien/components/MesInterventionsTechnicien/MesInterventionsTechnicien';

// « Mes interventions » du technicien : sa page d'arrivée à la connexion (RG1)
export default function TechnicienPage() {
    return (
        <EspaceTechnicien>
            <MesInterventionsTechnicien />
        </EspaceTechnicien>
    );
}
