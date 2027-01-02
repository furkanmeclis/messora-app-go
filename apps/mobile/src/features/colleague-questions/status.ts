import {
    CircleCheck,
    CircleHelp,
    ClockAlert,
    Hourglass,
    Undo2,
    type LucideIcon,
} from 'lucide-react-native';

import type { PillTone } from '@/ui/kit';

import type { ColleagueQuestion } from './logic';

/** How a question stands: always a word and an icon, never a colour alone. */
export const STATUS: Record<
    ColleagueQuestion['status'],
    { icon: LucideIcon; tone: PillTone }
> = {
    waiting: { icon: Hourglass, tone: 'warning' },
    answered: { icon: CircleCheck, tone: 'success' },
    unknown: { icon: CircleHelp, tone: 'warning' },
    expired: { icon: ClockAlert, tone: 'danger' },
    withdrawn: { icon: Undo2, tone: 'neutral' },
};
