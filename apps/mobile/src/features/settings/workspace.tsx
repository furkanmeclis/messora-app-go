import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Lock } from 'lucide-react-native';
import type { ReactNode } from 'react';

import { unwrap } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi, useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { localeNames, isLocale } from '@/i18n/config';
import { useI18n } from '@/i18n/i18n';
import { WorkspaceAvatar } from '@/navigation/workspace-switcher';
import { Form, FormItem, FormSection, StateView } from '@/ui/kit';

import { AutoRepliesSection } from './auto-replies';
import { InfoRow, openWeb, SettingsPage } from './common';
import { countryName } from './region';

const cap = (s: string) => (s ? s[0]!.toLocaleUpperCase() + s.slice(1) : s);

/**
 * The workspace's general settings as far as the member's role may see
 * them (`settings.read`); editing happens in the web panel (`settings.update`
 * gets a direct link). Plans and billing are never shown in the app.
 */
export function WorkspaceSettingsScreen() {
    const { t, locale } = useI18n();
    const can = useCan();
    const { api, ws } = useApi();
    const { colors } = useTheme();
    const allowed = can('settings.read');
    const editable = can('settings.update');
    const settings = useQuery({
        queryKey: qk.settings(ws.id),
        enabled: allowed,
        queryFn: async () => (await unwrap(api.GET('/settings'))).data,
    });
    // The company's region and its billing; changed only on the web.
    // Older servers do not have it: the section is then left out.
    const region = useQuery({
        queryKey: qk.region(ws.id),
        enabled: allowed,
        retry: false,
        queryFn: async () => (await unwrap(api.GET('/settings/region'))).data,
    });

    const frame = (children: ReactNode) => (
        <SettingsPage
            title={t('settings.workspace')}
            testID="settings-workspace-screen"
        >
            {children}
        </SettingsPage>
    );
    if (!allowed)
        return frame(
            <StateView
                kind="empty"
                icon={Lock}
                title={t('settings.workspaceForbidden')}
            />,
        );
    if (settings.isPending) return frame(<StateView kind="loading" />);
    if (!settings.data)
        return frame(
            <StateView
                kind="error"
                body={errorMessage(t, settings.error)}
                onRetry={() => void settings.refetch()}
            />,
        );
    const s = settings.data;
    return frame(
        <Form>
            <FormSection
                footer={
                    editable
                        ? t('settings.workspaceEditable')
                        : t('settings.workspaceReadOnly')
                }
            >
                <FormItem
                    title={s.organization_name || ws.name}
                    subtitle={ws.host}
                    leading={<WorkspaceAvatar ws={ws} size={44} />}
                />
            </FormSection>
            <FormSection>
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
            </FormSection>
            {region.data ? (
                <FormSection
                    title={t('settings.companyRegion')}
                    footer={
                        region.data.locked
                            ? t('settings.companyRegionLocked')
                            : t('settings.companyRegionHint')
                    }
                >
                    <InfoRow
                        testID="workspace-region"
                        label={t('settings.companyRegionCountry')}
                        value={countryName(region.data.country, locale)}
                    />
                    <InfoRow
                        testID="workspace-billing"
                        label={t('settings.companyRegionBilling')}
                        value={
                            region.data.billing.currency === 'TRY'
                                ? t('settings.billingTry', {
                                      tax:
                                          region.data.billing
                                              .tax_included_name ?? 'KDV',
                                  })
                                : t('settings.billingUsd')
                        }
                    />
                </FormSection>
            ) : null}
            <FormSection title={t('settings.security')}>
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
            </FormSection>
            <AutoRepliesSection editable={editable} />
            {editable ? (
                <FormSection>
                    <FormItem
                        testID="workspace-edit-web"
                        title={t('settings.editInWeb')}
                        tone="accent"
                        leading={
                            <ExternalLink color={colors.primary} size={18} />
                        }
                        onPress={() => void openWeb(ws, '/settings')}
                    />
                </FormSection>
            ) : null}
        </Form>,
    );
}
