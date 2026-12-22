'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TriangleAlert } from 'lucide-react';
import { notify } from '@/components/notify';
import { useFormatDateTime } from '@/components/display-preferences';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useNumbers, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { setIysRequirementAction } from '../../../iys-actions';
import { ConfirmReason } from '../../confirm-reason';

/** The requirement switch (with a reason) and the exempt companies. */
export function IysRequirement({
    settings,
    exemptions,
}: {
    settings: Schemas['PlatformIysSettings'];
    exemptions: Schemas['PlatformIysExemption'][];
}) {
    const t = useT();
    const router = useRouter();
    const { number: fmt } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const on = settings.required;
    return (
        <>
            <Card data-testid="iys-requirement" data-required={on}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        {t('platform.iys.requirement')}
                        <Badge variant={on ? 'default' : 'outline'}>
                            {on ? t('platform.iys.on') : t('platform.iys.off')}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        {t('platform.iys.requirementHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <p className="text-sm text-muted-foreground">
                        {t('platform.iys.exemptCount', {
                            n: fmt(settings.exemptions),
                        })}
                    </p>
                    {!on && (
                        <Alert>
                            <TriangleAlert className="text-amber-600" />
                            <AlertDescription>
                                {t('platform.iys.turnOnWarning')}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div>
                        <ConfirmReason
                            label={
                                on
                                    ? t('platform.iys.turnOff')
                                    : t('platform.iys.turnOn')
                            }
                            title={
                                on
                                    ? t('platform.iys.turnOff')
                                    : t('platform.iys.turnOn')
                            }
                            description={
                                on ? undefined : t('platform.iys.turnOnWarning')
                            }
                            variant={on ? 'outline' : 'default'}
                            destructive={!on}
                            testId="iys-requirement-toggle"
                            onConfirm={async (reason) => {
                                const ok = notify(
                                    await setIysRequirementAction(!on, reason),
                                );
                                if (ok) router.refresh();
                                return ok;
                            }}
                        />
                    </div>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>{t('platform.iys.exemptions')}</CardTitle>
                    <CardDescription>
                        {t('platform.iys.exemptionsHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {exemptions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('platform.iys.noExemptions')}
                        </p>
                    ) : (
                        <ul className="divide-y" data-testid="iys-exemptions">
                            {exemptions.map((e) => (
                                <li key={e.tenant.id} className="py-2 text-sm">
                                    <Link
                                        href={`/tenants/${e.tenant.id}?tab=settings`}
                                        className="font-medium underline-offset-2 hover:underline"
                                    >
                                        {e.tenant.name}
                                    </Link>
                                    <p className="text-xs text-muted-foreground">
                                        {e.reason} · {e.created_by?.name ?? '—'}{' '}
                                        · {formatDateTime(e.created_at)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </>
    );
}
