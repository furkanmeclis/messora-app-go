'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, Trash2 } from 'lucide-react';
import { ClickfixNumbers } from '@/components/clickfix-numbers';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import {
    choicesOf,
    connectAddress,
    sameChoices,
    toRequest,
} from '@/lib/clickfix';
import type { Schemas } from '@/lib/types';
import { disconnectClickfixAction, updateClickfixAction } from '../actions';

/** ClickFix's own address, where a connection is started. */
const CLICKFIX_URL = 'https://getclickfix.com';

/** The connected ClickFix organisations, their numbers and who answers. */
export function ClickfixPanel({
    overview,
}: {
    overview: Schemas['ClickfixOverview'];
}) {
    const t = useT();
    const waiting = overview.waiting_request;
    return (
        <Card data-testid="clickfix-panel">
            <CardHeader>
                <CardTitle>{t('clickfix.panel.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
                {waiting && (
                    <Alert data-testid="clickfix-waiting">
                        <AlertDescription>
                            <p>
                                {t('clickfix.panel.waiting', {
                                    organization: waiting.organization_name,
                                })}
                            </p>
                            <Button size="sm" className="mt-2" asChild>
                                <Link
                                    href={connectAddress({
                                        request_id: waiting.id,
                                    })}
                                >
                                    {t('clickfix.panel.continue')}
                                </Link>
                            </Button>
                        </AlertDescription>
                    </Alert>
                )}
                {overview.connections.length === 0 && !waiting && (
                    <div className="space-y-3 text-sm text-muted-foreground">
                        <p>{t('clickfix.panel.empty')}</p>
                        <Button variant="outline" size="sm" asChild>
                            <a
                                href={CLICKFIX_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <ExternalLink /> {t('clickfix.panel.open')}
                            </a>
                        </Button>
                    </div>
                )}
                {overview.connections.map((c) => (
                    <Connection
                        // Another settings version: the form starts anew.
                        key={`${c.id}-${c.settings_version}`}
                        connection={c}
                        numbers={overview.numbers}
                    />
                ))}
            </CardContent>
        </Card>
    );
}

function Connection({
    connection: c,
    numbers,
}: {
    connection: Schemas['ClickfixConnection'];
    numbers: Schemas['ClickfixNumber'][];
}) {
    const t = useT();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const saved = choicesOf(c.numbers);
    const [value, setValue] = useState(saved);
    const [pending, start] = useTransition();
    const run = (fn: () => ReturnType<typeof disconnectClickfixAction>) =>
        start(async () => {
            const r = await fn();
            notify(r);
            if (r.ok) router.refresh();
        });
    return (
        <section
            className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0"
            data-testid="clickfix-connection"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="flex items-center gap-2 font-medium break-words">
                        {c.organization_name}
                        {c.test && (
                            <Badge variant="outline">
                                {t('clickfix.connect.test')}
                            </Badge>
                        )}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                        {t('clickfix.panel.since', {
                            date: formatDateTime(c.activated_at),
                        })}
                    </p>
                </div>
                <AlertDialog>
                    <AlertDialogTrigger asChild>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={pending}
                            data-testid="clickfix-disconnect"
                        >
                            <Trash2 /> {t('clickfix.panel.disconnect')}
                        </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>
                                {t('clickfix.panel.disconnectTitle', {
                                    organization: c.organization_name,
                                })}
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                                {t('clickfix.panel.disconnectBody')}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>
                                {t('common.cancel')}
                            </AlertDialogCancel>
                            <AlertDialogAction
                                variant="destructive"
                                onClick={() =>
                                    run(() => disconnectClickfixAction(c.id))
                                }
                                data-testid="clickfix-disconnect-confirm"
                            >
                                {t('clickfix.panel.disconnect')}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
            <ClickfixNumbers
                numbers={numbers}
                connectionId={c.id}
                value={value}
                onChange={setValue}
                disabled={pending}
            />
            <Button
                disabled={
                    pending || value.length === 0 || sameChoices(value, saved)
                }
                onClick={() =>
                    run(() => updateClickfixAction(c.id, toRequest(value)))
                }
                data-testid="clickfix-save"
            >
                {pending && <Spinner />}
                {t('clickfix.panel.save')}
            </Button>
        </section>
    );
}
