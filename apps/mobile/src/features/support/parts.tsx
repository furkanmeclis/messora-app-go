import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { useTheme } from '@/design/theme';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';

import type { TicketStatus } from './api';

export { IconTap, Pill } from '@/ui/kit';
export type Tone = 'primary' | 'warning' | 'success' | 'neutral' | 'danger';

export const STATUS_TONE: Record<TicketStatus, Tone> = {
    open: 'primary',
    pending: 'warning',
    resolved: 'success',
    closed: 'neutral',
};

/** A line of muted footnote text. */
export function Muted({
    children,
    center,
    testID,
}: {
    children: ReactNode;
    center?: boolean;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            selectable
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: colors.textMuted,
                    textAlign: center ? 'center' : undefined,
                },
            ]}
        >
            {children}
        </Text>
    );
}
