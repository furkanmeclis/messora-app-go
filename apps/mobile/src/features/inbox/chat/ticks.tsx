import { AlertCircle, Check, CheckCheck, Clock3 } from 'lucide-react-native';

import type { ticks } from '../format';

export type TickKind = ReturnType<typeof ticks>;

/**
 * Delivery state of our messages, as on WhatsApp: a clock while sending,
 * one tick sent, two delivered, two blue read, a red mark when it failed.
 */
export function TickIcon({
    kind,
    color,
    readColor,
    failedColor,
    size = 16,
    label,
}: {
    kind: TickKind;
    color: string;
    readColor: string;
    failedColor: string;
    size?: number;
    label?: string;
}) {
    const a11y = label ? { accessibilityLabel: label } : {};
    switch (kind) {
        case 'clock':
            return <Clock3 color={color} size={size - 3} {...a11y} />;
        case 'one':
            return <Check color={color} size={size} {...a11y} />;
        case 'two':
            return <CheckCheck color={color} size={size} {...a11y} />;
        case 'read':
            return (
                <CheckCheck
                    color={readColor}
                    size={size}
                    strokeWidth={2.4}
                    {...a11y}
                />
            );
        case 'failed':
            return (
                <AlertCircle color={failedColor} size={size - 2} {...a11y} />
            );
        default:
            return null;
    }
}
