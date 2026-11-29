'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import {
    NotificationMatrix,
    type Channel,
    type MatrixRow,
} from '@/components/notification-matrix';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { saveDefaultsAction } from '../../account/notifications/actions';

type Defaults = Schemas['NotificationDefaults'];
type Digest = Schemas['NotificationDigest'];

const rowsOf = (d: Defaults): MatrixRow[] =>
    d.events.map((e) => ({
        kind: e.kind,
        category: e.category,
        in_app: e.in_app,
        push: e.push,
        mobile_push: e.mobile_push,
        email: e.email,
        defaults: e.catalog,
        locked: e.locked,
    }));

/** The workspace's default channels per event and e-mail delivery. */
export function DefaultsForm({
    defaults,
    readOnly,
}: {
    defaults: Defaults;
    readOnly: boolean;
}) {
    const t = useT();
    const [rows, setRows] = useState(() => rowsOf(defaults));
    const [digest, setDigest] = useState<Digest>(defaults.email_digest);
    const [pending, start] = useTransition();
    const change = (kind: string, c: Channel, on: boolean) =>
        setRows((rs) =>
            rs.map((r) => (r.kind === kind ? { ...r, [c]: on } : r)),
        );
    const save = () =>
        start(async () => {
            const res = await saveDefaultsAction({
                events: rows.map((r) => ({
                    kind: r.kind,
                    in_app: r.in_app,
                    push: r.push,
                    mobile_push: r.mobile_push,
                    email: r.email,
                })),
                email_digest: digest,
            });
            if (!res.ok) return void toast.error(res.message);
            toast.success(res.message);
            setRows(rowsOf(res.data));
        });
    return (
        <div className="grid max-w-5xl gap-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t('notifications.workspace.title')}</CardTitle>
                    <CardDescription>
                        {t('notifications.workspace.description')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-6">
                    <NotificationMatrix
                        rows={rows}
                        onChange={change}
                        disabled={readOnly || pending}
                    />
                    <div className="grid gap-2">
                        <p className="text-sm font-medium">
                            {t('notifications.prefs.digest.title')}
                        </p>
                        <Segmented
                            aria-label={t('notifications.prefs.digest.title')}
                            disabled={readOnly || pending}
                            value={digest}
                            onValueChange={setDigest}
                            options={(
                                ['immediate', 'hourly', 'daily'] as const
                            ).map((v) => ({
                                value: v,
                                label: t(`notifications.prefs.digest.${v}`),
                            }))}
                        />
                    </div>
                    {!readOnly && (
                        <div>
                            <Button onClick={save} disabled={pending}>
                                {t('notifications.prefs.save')}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
