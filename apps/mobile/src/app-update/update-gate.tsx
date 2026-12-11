import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { config } from '@/config';
import { useTheme } from '@/design/theme';
import { AuthButton } from '@/features/auth/auth-ui';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';
import { useWorkspaces } from '@/workspace/workspaces';

import { fetchPlatformRules } from './app-config';
import {
    updateMessage,
    updateNeed,
    type PlatformRules,
    type UpdateNeed,
} from './version';

/** At most one check in this window (launch and every return to the foreground). */
export const CHECK_INTERVAL_MS = 5 * 60_000;
/** The version the "update available" hint was last shown for. */
const HINTED_KEY = 'messora.update.hinted';
/** The hint waits until the first screen has settled (and the splash is gone). */
const HINT_DELAY_MS = 2500;

function openStore(rules: PlatformRules, failed: string) {
    Linking.openURL(rules.store_url).catch(() => Alert.alert(failed));
}

/**
 * The update flow (docs/MOBILE-101.md): at launch and when the app returns
 * to the foreground, at most every five minutes, it reads the version
 * rules. Older than the minimum: a blocking screen with the store button,
 * nothing else is reachable. Older than the latest only: a dismissible hint,
 * once per version. When the server can't be reached the app starts as
 * usual and the next check tries again.
 */
export function UpdateGate({
    children,
    onBlocking,
    version = Application.nativeApplicationVersion,
}: {
    children: ReactNode;
    /** The blocking screen is up (the launch animation may leave). */
    onBlocking?: () => void;
    /** For tests: the app's own version. */
    version?: string | null;
}) {
    const { t, locale } = useI18n();
    const { workspaces, activeId } = useWorkspaces();
    const origin =
        workspaces.find((w) => w.id === activeId)?.origin ??
        `https://${config.defaultHost}`;
    // Launch and every return to the foreground (the query client's focus
    // follows the app state), at most every five minutes. Unreachable:
    // the query errors and keeps the last good answer, or none.
    const rules = useQuery({
        queryKey: ['app-config', origin],
        queryFn: async () => {
            const r = await fetchPlatformRules(origin);
            if (!r) throw new Error('app config unavailable');
            return r;
        },
        staleTime: CHECK_INTERVAL_MS,
        refetchOnWindowFocus: true,
        retry: false,
        meta: { persist: false },
    });
    const need: UpdateNeed = useMemo(
        () => updateNeed(version, rules.data),
        [version, rules.data],
    );

    useEffect(() => {
        if (need.kind !== 'available') return;
        let alive = true;
        const timer = setTimeout(() => {
            void AsyncStorage.getItem(HINTED_KEY)
                .catch(() => null)
                .then((hinted) => {
                    if (!alive || hinted === need.version) return;
                    void AsyncStorage.setItem(HINTED_KEY, need.version).catch(
                        () => undefined,
                    );
                    Alert.alert(
                        t('app.updateAvailableTitle'),
                        updateMessage(need.rules, locale) ??
                            t('app.updateAvailableBody', {
                                version: need.version,
                            }),
                        [
                            { text: t('app.later'), style: 'cancel' },
                            {
                                text: t('app.update'),
                                isPreferred: true,
                                onPress: () =>
                                    openStore(
                                        need.rules,
                                        t('app.openStoreFailed'),
                                    ),
                            },
                        ],
                    );
                });
        }, HINT_DELAY_MS);
        return () => {
            alive = false;
            clearTimeout(timer);
        };
    }, [need, t, locale]);

    const blocking = need.kind === 'required';
    useEffect(() => {
        if (blocking) onBlocking?.();
    }, [blocking, onBlocking]);

    if (need.kind === 'required') return <UpdateRequired rules={need.rules} />;
    return children;
}

/** The blocking screen: why, and the store button. */
export function UpdateRequired({ rules }: { rules: PlatformRules }) {
    const { t, locale } = useI18n();
    const { colors, spacing } = useTheme();
    const insets = useSafeAreaInsets();
    return (
        <ScrollView
            testID="update-required"
            style={{ flex: 1, backgroundColor: colors.background }}
            contentContainerStyle={{
                flexGrow: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: spacing.lg,
                paddingTop: insets.top + spacing.xl,
                paddingBottom: insets.bottom + spacing.xl,
                paddingLeft: insets.left + spacing.xl,
                paddingRight: insets.right + spacing.xl,
            }}
        >
            <MessoraMark size={72} title="Messora" />
            <View style={{ gap: spacing.sm, maxWidth: 420 }}>
                <Text
                    accessibilityRole="header"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.title,
                        { color: colors.text, textAlign: 'center' },
                    ]}
                >
                    {t('app.updateRequiredTitle')}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.body,
                        { color: colors.textMuted, textAlign: 'center' },
                    ]}
                >
                    {updateMessage(rules, locale) ??
                        t('app.updateRequiredBody')}
                </Text>
            </View>
            <View
                style={{
                    alignSelf: 'stretch',
                    maxWidth: 420,
                    width: '100%',
                    marginHorizontal: 'auto',
                }}
            >
                <AuthButton
                    testID="update-required-store"
                    label={t('app.update')}
                    onPress={() => openStore(rules, t('app.openStoreFailed'))}
                />
            </View>
        </ScrollView>
    );
}
