import { getT } from '@/i18n/server';
import type { MessageKey } from '@/i18n/translate';
import { PageHeading } from '../panel-header';

export type SettingsPageKey =
    | 'general'
    | 'approvals'
    | 'regional'
    | 'security'
    | 'plan'
    | 'billing'
    | 'meta'
    | 'meta-rates'
    | 'consent'
    | 'iys'
    | 'campaign-protection'
    | 'quiet-hours'
    | 'template-defaults'
    | 'library'
    | 'quick-replies'
    | 'mcp'
    | 'ai'
    | 'email'
    | 'notifications'
    | 'privacy'
    | 'referrals';

/** The title and description of a settings page (settingsNav.pages.*). */
export async function SettingsHeading({
    page,
    actions,
}: {
    page: SettingsPageKey;
    actions?: React.ReactNode;
}) {
    const t = await getT();
    return (
        <PageHeading
            title={t(`settingsNav.pages.${page}.title` as MessageKey)}
            description={t(
                `settingsNav.pages.${page}.description` as MessageKey,
            )}
            actions={actions}
        />
    );
}
