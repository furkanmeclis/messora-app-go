import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Lock } from 'lucide-react-native';
import { View } from 'react-native';

import { unwrap } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { localeNames, isLocale } from '@/i18n/config';
import { useT } from '@/i18n/i18n';
import {
    Banner,
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    Screen,
    Section,
} from '@/ui';
import { WorkspaceAvatar } from '@/navigation/workspace-switcher';

import { InfoRow, openWeb, useBack, useContentStyle } from './common';

const cap = (s: string) => (s ? s[0]!.toLocaleUpperCase() + s.slice(1) : s);

/**
 * The workspace's general settings as far as the member's role may see
 * them (`settings.read`); editing happens in the web panel (`settings.update`
 * gets a direct link). Plans and billing are never shown in the app.
 */
export function WorkspaceSettingsScreen() {
    const t = useT();
    const back = useBack();
    const can = useCan();
    const { api, ws } = useApi();
    const content = useContentStyle();
    const { spacing } = useTheme();
    const allowed = can('settings.read');
    const editable = can('settings.update');
    const settings = useQuery({
        queryKey: qk.settings(ws.id),
        enabled: allowed,
        queryFn: async () => (await unwrap(api.GET('/settings'))).data,
    });

    const frame = (children: React.ReactNode) => (
        <Screen
            title={t('settings.workspace')}
            onBack={back}
            testID="settings-workspace-screen"
            contentContainerStyle={content}
        >
            {children}
        </Screen>
    );
    if (!allowed)
        return frame(
            <EmptyState icon={Lock} title={t('settings.workspaceForbidden')} />,
        );
    if (settings.isPending) return frame(<LoadingState />);
    if (!settings.data)
        return frame(
            <ErrorState
                body={errorMessage(t, settings.error)}
                onRetry={() => void settings.refetch()}
            />,
        );
    const s = settings.data;
    return frame(
        <>
            <View
                style={{
                    padding: spacing.lg,
                    gap: spacing.md,
                    alignItems: 'flex-start',
                }}
            >
                <WorkspaceAvatar ws={ws} size={56} />
                <Banner
                    tone="info"
                    title={
                        editable
                            ? t('settings.workspaceEditable')
                            : t('settings.workspaceReadOnly')
                    }
                />
            </View>
            <Section>
                <InfoRow
                    label={t('settings.organizationName')}
                    value={s.organization_name || ws.name}
                />
                <InfoRow label={t('settings.host')} value={ws.host} />
                <InfoRow
                    label={t('settings.defaultLanguage')}
                    value={
                        isLocale(s.default_locale)
                            ? localeNames[s.default_locale]
                            : String(s.default_locale)
                    }
                />
                <InfoRow
                    label={t('settings.defaultTimezone')}
                    value={s.default_timezone}
                />
                <InfoRow
                    label={t('settings.dateFormat')}
                    value={String(s.date_format).toUpperCase()}
                />
                <InfoRow
                    label={t('settings.timeFormat')}
                    value={String(s.time_format)}
                />
            </Section>
            <Section title={t('settings.security')}>
                <InfoRow
                    label={t('settings.sessionLifetime')}
                    value={t('settings.sessionLifetimeValue', {
                        count: s.session_lifetime_days,
                    })}
                />
                <InfoRow
                    label={t('settings.sessionIdle')}
                    value={t('settings.sessionIdleValue', {
                        count: s.session_idle_hours,
                    })}
                />
                <InfoRow
                    label={t('settings.mfaRoles')}
                    value={
                        s.mfa_required_roles.length
                            ? s.mfa_required_roles.map(cap).join(', ')
                            : t('settings.mfaRolesNone')
                    }
                />
            </Section>
            {editable ? (
                <View style={{ padding: spacing.lg }}>
                    <Button
                        testID="workspace-edit-web"
                        label={t('settings.editInWeb')}
                        icon={ExternalLink}
                        variant="secondary"
                        block
                        onPress={() => void openWeb(ws, '/settings')}
                    />
                </View>
            ) : null}
        </>,
    );
}
