import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useT } from '@/i18n/i18n';
import { useTheme } from '@/design/theme';

import { Button } from './button';
import { Text } from './text';

function StateFrame({
    icon: Icon,
    tone = 'primary',
    title,
    body,
    action,
    testID,
}: {
    icon: LucideIcon;
    tone?: 'primary' | 'danger';
    title: string;
    body?: string;
    action?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing, radius } = useTheme();
    return (
        <View
            testID={testID}
            style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.xxl,
                gap: spacing.md,
            }}
        >
            <View
                style={{
                    width: 64,
                    height: 64,
                    borderRadius: radius.xxl,
                    backgroundColor:
                        tone === 'danger'
                            ? colors.surfaceSunken
                            : colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Icon
                    color={tone === 'danger' ? colors.danger : colors.primary}
                    size={28}
                    strokeWidth={2}
                />
            </View>
            <Text variant="heading" align="center">
                {title}
            </Text>
            {body ? (
                <Text
                    color="textMuted"
                    align="center"
                    style={{ maxWidth: 420 }}
                >
                    {body}
                </Text>
            ) : null}
            {action}
        </View>
    );
}

export function EmptyState({
    icon = Inbox,
    title,
    body,
    action,
}: {
    icon?: LucideIcon;
    title?: string;
    body?: string;
    action?: ReactNode;
}) {
    const t = useT();
    return (
        <StateFrame
            testID="empty-state"
            icon={icon}
            title={title ?? t('states.emptyTitle')}
            body={body}
            action={action}
        />
    );
}

export function ErrorState({
    title,
    body,
    onRetry,
}: {
    title?: string;
    body?: string;
    onRetry?: () => void;
}) {
    const t = useT();
    return (
        <StateFrame
            testID="error-state"
            icon={CircleAlert}
            tone="danger"
            title={title ?? t('states.errorTitle')}
            body={body ?? t('states.errorBody')}
            action={
                onRetry ? (
                    <Button
                        label={t('common.retry')}
                        variant="secondary"
                        onPress={onRetry}
                    />
                ) : undefined
            }
        />
    );
}

export function LoadingState({ label }: { label?: string }) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const text = label ?? t('common.loading');
    return (
        <View
            testID="loading-state"
            role="progressbar"
            accessibilityLabel={text}
            accessibilityState={{ busy: true }}
            style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.md,
            }}
        >
            <ActivityIndicator color={colors.primary} />
            <Text color="textMuted">{text}</Text>
        </View>
    );
}
