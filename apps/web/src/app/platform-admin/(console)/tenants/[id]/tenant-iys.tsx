'use client';

import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { setIysExemptionAction } from '../../../iys-actions';
import { ConfirmReason } from '../../confirm-reason';

/** The company's İYS state: required, exempt, the extension; exemption
 * with a reason. */
export function TenantIys({
    tenantId,
    iys,
}: {
    tenantId: string;
    iys: Schemas['PlatformTenantIys'];
}) {
    const t = useT();
    const router = useRouter();
    const state = iys.extension_state || 'none';
    return (
        <Card data-testid="tenant-iys" data-exempt={iys.exempt}>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" />
                    {t('platform.iys.tenantTitle')}
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm">
                <div className="flex flex-wrap gap-1.5">
                    <Badge variant={iys.required ? 'default' : 'outline'}>
                        {iys.required
                            ? t('platform.iys.required')
                            : t('platform.iys.notRequired')}
                    </Badge>
                    {iys.exempt && (
                        <Badge variant="secondary">
                            {t('platform.iys.exempt')}
                        </Badge>
                    )}
                    <Badge variant="outline">
                        {t('platform.iys.extension', {
                            state: t(`platform.iys.states.${state as 'none'}`),
                        })}
                    </Badge>
                    {iys.configured && (
                        <Badge variant="outline">
                            {t('platform.iys.configured')}
                        </Badge>
                    )}
                </div>
                {iys.exempt && iys.exemption_reason && (
                    <p className="text-muted-foreground">
                        {t('platform.iys.reason', {
                            reason: iys.exemption_reason,
                        })}
                    </p>
                )}
                <div>
                    <ConfirmReason
                        label={
                            iys.exempt
                                ? t('platform.iys.unexempt')
                                : t('platform.iys.exemptAction')
                        }
                        title={
                            iys.exempt
                                ? t('platform.iys.unexempt')
                                : t('platform.iys.exemptAction')
                        }
                        description={t('platform.iys.exemptHint')}
                        testId="tenant-iys-exemption"
                        onConfirm={async (reason) => {
                            const ok = notify(
                                await setIysExemptionAction(
                                    tenantId,
                                    !iys.exempt,
                                    reason,
                                ),
                            );
                            if (ok) router.refresh();
                            return ok;
                        }}
                    />
                </div>
            </CardContent>
        </Card>
    );
}
