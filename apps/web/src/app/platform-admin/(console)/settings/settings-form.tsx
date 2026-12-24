'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { notify } from '@/components/notify';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updatePlatformSettingsAction } from '../../actions';

function Value({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-mono text-sm break-all">{value}</dd>
        </div>
    );
}

export function SettingsForm({
    settings: s,
}: {
    settings: Schemas['PlatformSettings'];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const save = (body: Schemas['UpdatePlatformSettingsRequest']) =>
        start(async () => {
            if (notify(await updatePlatformSettingsAction(body)))
                router.refresh();
        });
    const notSet = t('platform.settings.notSet');
    return (
        <>
            <Card>
                <CardHeader>
                    <CardTitle>{t('platform.settings.signup')}</CardTitle>
                    <CardDescription>
                        {t('platform.settings.signupHint')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Label className="flex items-center gap-3 font-normal">
                        <Switch
                            data-testid="signup-enabled"
                            checked={s.signup_enabled}
                            disabled={pending}
                            onCheckedChange={(v) => save({ signup_enabled: v })}
                        />
                        {s.signup_enabled ? t('common.on') : t('common.off')}
                    </Label>
                </CardContent>
            </Card>
            <Card className="xl:order-last xl:col-span-2">
                <CardHeader>
                    <CardTitle>{t('platform.settings.addresses')}</CardTitle>
                </CardHeader>
                <CardContent>
                    <dl className="grid gap-4 sm:grid-cols-3">
                        <Value
                            label={t('platform.settings.baseDomain')}
                            value={s.base_domain || notSet}
                        />
                        <Value
                            label={t('platform.settings.adminUrl')}
                            value={s.admin_url ?? notSet}
                        />
                        <Value
                            label={t('platform.settings.platformUrl')}
                            value={s.platform_url ?? notSet}
                        />
                    </dl>
                </CardContent>
            </Card>
        </>
    );
}
