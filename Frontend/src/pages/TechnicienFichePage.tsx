import { useParams } from 'react-router-dom';
import { EspaceTechnicien } from '../features/technicien/components/EspaceTechnicien/EspaceTechnicien';
import { FicheInterventionTechnicien } from '../features/technicien/components/FicheInterventionTechnicien/FicheInterventionTechnicien';

// Fiche d'une intervention du technicien, ouverte depuis une card de sa liste
export default function TechnicienFichePage() {
    const { id = '' } = useParams();
    // key : une autre intervention repart d'un état neuf
    return (
        <EspaceTechnicien>
            <FicheInterventionTechnicien key={id} id={id} />
        </EspaceTechnicien>
    );
}
