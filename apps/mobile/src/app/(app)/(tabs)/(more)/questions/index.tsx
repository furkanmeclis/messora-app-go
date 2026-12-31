import { QuestionsScreen } from '@/features/questions/questions-screen';
import { ModuleGate } from '@/navigation/use-modules';

export default function QuestionsRoute() {
    return (
        <ModuleGate module="questions">
            <QuestionsScreen />
        </ModuleGate>
    );
}
