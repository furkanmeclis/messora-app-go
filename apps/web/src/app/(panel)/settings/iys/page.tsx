import type { Metadata } from 'next';
import Link from 'next/link';
import { Info, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { iysExtensionActive } from '@/lib/iys';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, User } from '@/lib/types';
import { SettingsHeading } from '../heading';
import { IysEvidence } from './evidence';
import { IysReports } from './reports';
import { IysSettingsForm } from './iys-settings';
import { IysTemplates } from './templates';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.iys.title') };
}

/** Settings › İYS: connection, opt-out reports, template checks, evidence. */
export default async function IysSettingsPage() {
    const me = await requirePermission('iys.read');
    const t = await getT();
    const status = (await api<Schemas['IysStatus']>('/iys/status')).data;
    const requirement = status.exempt ? (
        <Alert data-testid="iys-exempt">
            <Info />
            <AlertDescription>{t('iys.requirement.exempt')}</AlertDescription>
        </Alert>
    ) : status.required ? (
        <Alert data-testid="iys-required">
            <ShieldCheck />
            <AlertDescription>{t('iys.requirement.required')}</AlertDescription>
        </Alert>
    ) : null;

    if (!iysExtensionActive(status.extension)) {
        return (
            <>
                <SettingsHeading page="iys" />
                <div className="max-w-3xl space-y-4">
                    {requirement}
                    <Alert data-testid="iys-not-installed">
                        <Info />
                        <AlertTitle>{t('iys.notInstalled.title')}</AlertTitle>
                        <AlertDescription className="space-y-3">
                            <p>{t('iys.notInstalled.body')}</p>
                            {can(me, 'extensions.manage') && (
                                <Button asChild size="sm">
                                    <Link href="/market/iys">
                                        {t('iys.notInstalled.open')}
                                    </Link>
                                </Button>
                            )}
                        </AlertDescription>
                    </Alert>
                </div>
            </>
        );
    }

    const manage = can(me, 'iys.manage');
    const [settings, reports, templates, users, consent] = await Promise.all([
        api<Schemas['IysSettings']>('/iys/settings').then((r) => r.data),
        api<Schemas['IysReport'][]>('/iys/reports?limit=50').then((r) => ({
            items: r.data,
            next: r.nextCursor ?? null,
        })),
        api<Schemas['IysTemplateCheck'][]>('/iys/templates').then(
            (r) => r.data,
        ),
        can(me, 'users.manage') || manage
            ? api<User[]>('/users')
                  .then((r) => r.data.filter((u) => u.status === 'active'))
                  .catch(() => [] as User[])
            : Promise.resolve([] as User[]),
        can(me, 'settings.read')
            ? api<Schemas['ConsentSettings']>('/settings/consent')
                  .then((r) => r.data)
                  .catch(() => null)
            : Promise.resolve(null),
    ]);
    return (
        <>
            <SettingsHeading page="iys" />
            <div className="max-w-5xl space-y-6">
                {requirement}
                <p className="text-sm text-muted-foreground">
                    {t('iys.scope')}
                </p>
                <IysSettingsForm
                    settings={settings}
                    members={users.map((u) => ({ id: u.id, name: u.name }))}
                    stopWords={consent?.keywords.stop ?? null}
                    readOnly={!manage}
                    canConsentSettings={can(me, 'settings.update')}
                />
                <IysReports initial={reports} readOnly={!manage} />
                <IysTemplates checks={templates} />
                <IysEvidence />
            </div>
        </>
    );
}
