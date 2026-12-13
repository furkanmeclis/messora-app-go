import {
    onlineManager,
    useQueryErrorResetBoundary,
} from '@tanstack/react-query';
import { WifiOff } from 'lucide-react-native';
import { Component, useSyncExternalStore, type ReactNode } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { captureError } from '@/reporting/reporter';
import { useT } from '@/i18n/i18n';

import { StateView } from './kit/states';
import { Text } from './text';

type Props = {
    children: ReactNode;
    /** What to show instead of the crashed subtree. */
    fallback: (reset: () => void) => ReactNode;
    onReset?: () => void;
};

/**
 * Catches render errors of a screen so one broken screen never takes the
 * whole app down; the person can retry it in place.
 */
class Boundary extends Component<Props, { failed: boolean }> {
    override state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    override componentDidCatch(error: unknown) {
        console.error('screen crashed', error);
        void captureError(error, 'js_error');
    }

    reset = () => {
        this.props.onReset?.();
        this.setState({ failed: false });
    };

    override render() {
        if (this.state.failed) return this.props.fallback(this.reset);
        return this.props.children;
    }
}

/** An error boundary with the app's error state and a retry. */
export function ErrorBoundary({ children }: { children: ReactNode }) {
    const t = useT();
    const { reset } = useQueryErrorResetBoundary();
    return (
        <Boundary
            onReset={reset}
            fallback={(retry) => (
                <StateView
                    kind="error"
                    title={t('states.crashTitle')}
                    body={t('states.crashBody')}
                    onRetry={retry}
                />
            )}
        >
            {children}
        </Boundary>
    );
}

export function useOnline(): boolean {
    return useSyncExternalStore(
        (fn) => onlineManager.subscribe(fn),
        () => onlineManager.isOnline(),
        () => true,
    );
}

/** A slim line under the header while the device is offline. */
export function OfflineBanner() {
    const online = useOnline();
    const t = useT();
    const { colors, spacing } = useTheme();
    if (online) return null;
    return (
        <View
            testID="offline-banner"
            role="alert"
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.xs + 2,
                backgroundColor: colors.surfaceSunken,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
            }}
        >
            <WifiOff color={colors.textMuted} size={14} />
            <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
                {t('common.offline')}
            </Text>
        </View>
    );
}
