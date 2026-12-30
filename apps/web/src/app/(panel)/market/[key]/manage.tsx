import { TriangleAlert } from 'lucide-react';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getLocale, getT } from '@/i18n/server';
import { api, ApiError } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Schemas, User } from '@/lib/types';
import { LogPanel } from './log-panel';
import { PeoplePanel } from './people-panel';
import { ReloadButton } from './reload-button';
import { SettingsPanel } from './settings-panel';

/** A part that cannot be read now is an error of its own, not the page's. */
const part = <T,>(path: string): Promise<T | null> =>
    api<T>(path)
        .then((r) => r.data)
        .catch((err) => {
            if (err instanceof ApiError && err.status !== 401) return null;
            throw err;
        });

/**
 * What an installed integration does: its settings with the field mapping,
 * the third party's people and the log of what went back and forth
 * (docs/EXTENSIONS.md 13.8). The same for every extension; a part the
 * extension does not have is left out.
 */
export async function ManageExtension({
    extensionKey,
    connected,
}: {
    extensionKey: string;
    connected: boolean;
}) {
    const [me, t, lang] = await Promise.all([
        requirePermission('extensions.manage'),
        getT(),
        getLocale(),
    ]);
    const base = `/extensions/${extensionKey}`;
    const [form, people, log, attributes, users] = await Promise.all([
        part<Schemas['ExtensionSettingsForm']>(
            `${base}/settings-form?lang=${lang}`,
        ),
        part<Schemas['ExtensionPeople']>(`${base}/people?lang=${lang}`),
        part<Schemas['ExtensionLog']>(`${base}/log?lang=${lang}`),
        can(me, 'contacts.read')
            ? part<string[]>('/contacts/attribute-keys')
            : [],
        can(me, 'users.manage') ? part<User[]>('/users') : null,
    ]);
    const hasPeople = people !== null && people.label !== '';
    return (
        <>
            {form === null ? (
                <Failed title={t('market.manage.settings.title')} />
            ) : (
                form.fields.length > 0 && (
                    <SettingsPanel
                        extensionKey={extensionKey}
                        form={form}
                        attributes={attributes ?? []}
                    />
                )
            )}
            {people === null && connected && (
                <Failed title={t('market.manage.people.title')} />
            )}
            {hasPeople && (
                <PeoplePanel
                    extensionKey={extensionKey}
                    initial={people}
                    connected={connected}
                    members={
                        users
                            ?.filter((u) => u.status === 'active')
                            .map((u) => ({ id: u.id, name: u.name })) ?? null
                    }
                />
            )}
            {log === null ? (
                <Failed title={t('market.manage.log.title')} />
            ) : (
                (connected || log.entries.length > 0) && (
                    <LogPanel extensionKey={extensionKey} initial={log} />
                )
            )}
        </>
    );

    function Failed({ title }: { title: string }) {
        return (
            <Card data-testid="manage-failed">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <TriangleAlert className="size-4 text-destructive" />
                        {title}
                    </CardTitle>
                    <CardDescription>
                        {t('market.manage.failed')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <ReloadButton />
                </CardContent>
            </Card>
        );
    }
}

/** While the parts are read. */
export function ManageLoading() {
    return (
        <Card aria-hidden data-testid="manage-loading">
            <CardHeader>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-64 max-w-full" />
            </CardHeader>
            <CardContent className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                ))}
            </CardContent>
        </Card>
    );
}
