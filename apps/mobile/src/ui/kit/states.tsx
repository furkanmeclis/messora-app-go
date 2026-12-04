import { CloudOff, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';

import { NativeButton } from './controls';
import { systemType } from './type';

/**
 * The empty, loading and error states every list and screen needs, in the
 * platform's style (centred icon, title, a short line and one native
 * button). Pick the variant with `kind`. An error has a red icon, so it is
 * not mistaken for an empty list.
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
    const error = props.kind === 'error';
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
                <View
                    style={{
                        width: 72,
                        height: 72,
                        borderRadius: 36,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: spacing.sm,
                        backgroundColor: error
                            ? colors.dangerSoft
                            : colors.surfaceSunken,
                    }}
                >
                    <Icon
                        color={error ? colors.danger : colors.textMuted}
                        size={32}
                        strokeWidth={1.75}
                    />
                </View>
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
