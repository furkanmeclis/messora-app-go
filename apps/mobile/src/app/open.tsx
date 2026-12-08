import * as Linking from 'expo-linking';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { AuthButton } from '@/features/auth/auth-ui';
import { useT } from '@/i18n/i18n';
import { parseAppLink, resolveLink } from '@/navigation/app-links';
import { keepPendingLink } from '@/navigation/pending-link';
import { MAX_FONT_SCALE, systemType } from '@/ui/kit';
import { useWorkspaces } from '@/workspace/workspaces';

/** The sign-in screen's parameters for a link's workspace. */
function workspaceParams(origin: string, workspace?: string) {
    return workspace ? { origin, workspace } : { origin };
}

/** The link's workspace, its address and the URL, for the "another workspace" state. */
function wrongWorkspace(url: string | undefined) {
    const link = parseAppLink(url);
    if (!link || link.kind !== 'app') return null;
    return {
        origin: link.origin,
        url: `${link.origin}${link.path}`,
        workspace: link.workspace,
    };
}

/**
 * Where every link that opens the app lands (src/app/+native-intent.tsx,
 * docs/DEEP_LINKS.md): it picks the signed-in workspace the link names,
 * switches to it and opens the screen; a link for a workspace this device
 * is not signed in to waits through the sign-in; a token page (verify,
 * reset, invitation) opens in an in-app browser tab, then sign-in.
 */
export default function OpenLink() {
    const t = useT();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    // `wrong`: set by this screen when the link is for a workspace the
    // person is not signed in to here, even after a sign-in.
    const {
        url,
        after,
        wrong: isWrong,
    } = useLocalSearchParams<{
        url?: string;
        after?: string;
        wrong?: string;
    }>();
    const { workspaces, activeId, switchTo, ready } = useWorkspaces();
    const done = useRef(false);

    useEffect(() => {
        if (!ready || done.current) return;
        done.current = true;
        const link = parseAppLink(url);
        if (!link) {
            router.replace('/');
            return;
        }
        const next = resolveLink(link, workspaces, activeId, after === '1');
        switch (next.action) {
            case 'browser':
                void Linking.openURL(next.url).catch(() => undefined);
                router.replace('/');
                return;
            case 'navigate': {
                const switching = next.workspaceId !== activeId;
                if (switching) switchTo(next.workspaceId);
                // After a workspace switch the shell remounts; go after it.
                setTimeout(
                    () =>
                        // withAnchor: a More screen gets the module list under it.
                        router.replace(next.href as never, {
                            withAnchor: true,
                        }),
                    switching ? 350 : 0,
                );
                return;
            }
            case 'token':
                void WebBrowser.openBrowserAsync(next.url)
                    .catch(() => undefined)
                    .then(() => {
                        if (next.workspaceId) {
                            if (next.workspaceId !== activeId)
                                switchTo(next.workspaceId);
                            router.replace('/');
                        } else {
                            router.replace({
                                pathname: '/sign-in',
                                params: workspaceParams(
                                    next.origin,
                                    next.workspace,
                                ),
                            });
                        }
                    });
                return;
            case 'sign-in':
                void keepPendingLink(url!).then(() =>
                    router.replace({
                        pathname: '/sign-in',
                        params: workspaceParams(next.origin, next.workspace),
                    }),
                );
                return;
            case 'wrong-workspace':
                router.setParams({ wrong: '1' });
                return;
        }
    }, [ready, url, after, workspaces, activeId, switchTo, router]);

    const wrong = wrongWorkspace(isWrong === '1' ? url : undefined);

    return (
        <View
            testID="open-link-screen"
            style={{
                flex: 1,
                backgroundColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
                padding: spacing.xl,
                gap: spacing.lg,
            }}
        >
            <Stack.Screen options={{ headerShown: false }} />
            {wrong ? (
                <>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        accessibilityRole="header"
                        style={[
                            systemType.title,
                            { color: colors.text, textAlign: 'center' },
                        ]}
                    >
                        {t('links.wrongTitle')}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.body,
                            { color: colors.textMuted, textAlign: 'center' },
                        ]}
                    >
                        {t('links.wrongBody')}
                    </Text>
                    <View style={{ alignSelf: 'stretch', gap: spacing.sm }}>
                        <AuthButton
                            testID="open-link-add-workspace"
                            label={t('links.addWorkspace')}
                            onPress={() => {
                                void keepPendingLink(wrong.url).then(() =>
                                    router.replace({
                                        pathname: '/sign-in',
                                        params: workspaceParams(
                                            wrong.origin,
                                            wrong.workspace,
                                        ),
                                    }),
                                );
                            }}
                        />
                        <AuthButton
                            testID="open-link-browser"
                            variant="secondary"
                            label={t('links.openInBrowser')}
                            onPress={() => {
                                void Linking.openURL(wrong.url).catch(
                                    () => undefined,
                                );
                                router.replace('/');
                            }}
                        />
                        <AuthButton
                            testID="open-link-back"
                            variant="secondary"
                            label={t('links.back')}
                            onPress={() => router.replace('/')}
                        />
                    </View>
                </>
            ) : (
                <>
                    <ActivityIndicator color={colors.primary} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {t('links.opening')}
                    </Text>
                </>
            )}
        </View>
    );
}
