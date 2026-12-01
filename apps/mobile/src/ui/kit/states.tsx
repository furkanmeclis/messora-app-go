import { CloudOff, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { NativeButton } from './controls';
import { systemType } from './type';

/**
 * The empty, loading and error states every list and screen needs, in the
 * platform's style (centred icon, title, a short line and one native
 * button). Pick the variant with `kind`.
 */
export function StateView(
    props:
        | {
              kind: 'empty';
              icon?: LucideIcon;
              title: string;
              body?: string;
              action?: { label: string; onPress: () => void };
              testID?: string;
          }
        | { kind: 'loading'; label?: string; testID?: string }
        | {
              kind: 'error';
              title?: string;
              body?: string;
              onRetry?: () => void;
              testID?: string;
          },
) {
    const { colors, spacing } = useTheme();
    const t = useT();
    if (props.kind === 'loading')
        return (
            <View
                testID={props.testID ?? 'state-loading'}
                style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: spacing.xxl,
                }}
            >
                <ActivityIndicator
                    size="large"
                    color={colors.primary}
                    accessibilityLabel={props.label ?? t('common.loading')}
                />
            </View>
        );
    const Icon = props.kind === 'error' ? CloudOff : props.icon;
    const title =
        props.kind === 'error'
            ? (props.title ?? t('states.errorTitle'))
            : props.title;
    const action =
        props.kind === 'error'
            ? props.onRetry
                ? { label: t('common.retry'), onPress: props.onRetry }
                : undefined
            : props.action;
    return (
        <View
            testID={props.testID ?? `state-${props.kind}`}
            style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.xxl,
                gap: spacing.sm,
            }}
        >
            {Icon ? (
                <Icon
                    color={colors.textMuted}
                    size={44}
                    strokeWidth={1.5}
                    style={{ marginBottom: spacing.sm }}
                />
            ) : null}
            <Text
                role="heading"
                style={[
                    systemType.title,
                    { color: colors.text, textAlign: 'center' },
                ]}
            >
                {title}
            </Text>
            {props.body ? (
                <Text
                    style={[
                        systemType.subhead,
                        { color: colors.textMuted, textAlign: 'center' },
                    ]}
                >
                    {props.body}
                </Text>
            ) : null}
            {action ? (
                <NativeButton
                    label={action.label}
                    onPress={action.onPress}
                    variant="outlined"
                    style={{ marginTop: spacing.md }}
                />
            ) : null}
        </View>
    );
}
