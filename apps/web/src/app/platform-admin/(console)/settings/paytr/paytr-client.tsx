'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberField } from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { savePaytrAction } from '../../../card-actions';
import { CopyField } from '../../copy-field';

/** PayTR settings: credentials (write-only), test mode, callbacks. */
export function PaytrForm({
    settings: s,
}: {
    settings: Schemas['PaytrSettings'];
}) {
    const t = useT();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [enabled, setEnabled] = useState(s.enabled);
    const [testMode, setTestMode] = useState(s.test_mode);
    const [merchantId, setMerchantId] = useState(s.merchant_id);
    const [key, setKey] = useState('');
    const [salt, setSalt] = useState('');
    const [ips, setIps] = useState(s.allowed_ips.join('\n'));
    const [days, setDays] = useState(s.auto_renew_days_before);
    const [retry, setRetry] = useState(s.retry_days.join(', '));
    const save = () =>
        start(async () => {
            const body: Schemas['UpdatePaytrSettingsRequest'] = {
                enabled,
                test_mode: testMode,
                merchant_id: merchantId.trim(),
                allowed_ips: ips
                    .split(/\s+/)
                    .map((x) => x.trim())
                    .filter(Boolean),
                auto_renew_days_before: days,
                retry_days: retry
                    .split(/[,\s]+/)
                    .map((x) => Number(x))
                    .filter((x) => Number.isInteger(x) && x > 0),
            };
            if (key.trim()) body.merchant_key = key.trim();
            if (salt.trim()) body.merchant_salt = salt.trim();
            if (notify(await savePaytrAction(body))) {
                setKey('');
                setSalt('');
                router.refresh();
            }
        });
    return (
        <div
            className="grid max-w-2xl gap-5 rounded-2xl border bg-card p-6"
            data-testid="paytr-form"
        >
            <div className="flex items-center justify-between gap-4">
                <Label htmlFor="paytr-enabled">
                    {t('cards.admin.paytr.enabled')}
                </Label>
                <Switch
                    id="paytr-enabled"
                    checked={enabled}
                    onCheckedChange={setEnabled}
                    data-testid="paytr-enabled"
                />
            </div>
            <div className="grid gap-2">
                <Label htmlFor="paytr-mid">
                    {t('cards.admin.paytr.merchantId')}
                </Label>
                <Input
                    id="paytr-mid"
                    value={merchantId}
                    inputMode="numeric"
                    onChange={(e) => setMerchantId(e.target.value)}
                    data-testid="paytr-merchant-id"
                />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
                <div className="grid gap-2">
                    <Label htmlFor="paytr-key">
                        {t('cards.admin.paytr.merchantKey')}
                    </Label>
                    <Input
                        id="paytr-key"
                        type="password"
                        autoComplete="off"
                        value={key}
                        placeholder={
                            s.merchant_key_set
                                ? t('cards.admin.paytr.secretSet')
                                : t('cards.admin.paytr.secretMissing')
                        }
                        onChange={(e) => setKey(e.target.value)}
                        data-testid="paytr-merchant-key"
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="paytr-salt">
                        {t('cards.admin.paytr.merchantSalt')}
                    </Label>
                    <Input
                        id="paytr-salt"
                        type="password"
                        autoComplete="off"
                        value={salt}
                        placeholder={
                            s.merchant_salt_set
                                ? t('cards.admin.paytr.secretSet')
                                : t('cards.admin.paytr.secretMissing')
                        }
                        onChange={(e) => setSalt(e.target.value)}
                        data-testid="paytr-merchant-salt"
                    />
                </div>
            </div>
            <div className="flex items-start justify-between gap-4">
                <div className="grid gap-1">
                    <Label htmlFor="paytr-test">
                        {t('cards.admin.paytr.testMode')}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                        {t('cards.admin.paytr.testModeHint')}
                    </p>
                </div>
                <Switch
                    id="paytr-test"
                    checked={testMode}
                    onCheckedChange={setTestMode}
                    data-testid="paytr-test-mode"
                />
            </div>
            <div className="grid gap-2">
                <Label>{t('cards.admin.paytr.callbackUrl')}</Label>
                <CopyField value={s.callback_url} testId="paytr-callback-url" />
            </div>
            <div className="grid gap-2">
                <Label htmlFor="paytr-ips">
                    {t('cards.admin.paytr.allowedIps')}
                </Label>
                <Textarea
                    id="paytr-ips"
                    rows={3}
                    value={ips}
                    onChange={(e) => setIps(e.target.value)}
                    className="font-mono text-xs"
                />
                <p className="text-xs text-muted-foreground">
                    {t('cards.admin.paytr.allowedIpsHint')}
                </p>
            </div>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 sm:items-end">
                <div className="grid gap-2">
                    <Label htmlFor="paytr-days">
                        {t('cards.admin.paytr.autoRenewDays')}
                    </Label>
                    <NumberField
                        id="paytr-days"
                        min={0}
                        max={30}
                        value={days}
                        onValueChange={(v) => setDays(v ?? 0)}
                    />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="paytr-retry">
                        {t('cards.admin.paytr.retryDays')}
                    </Label>
                    <Input
                        id="paytr-retry"
                        value={retry}
                        onChange={(e) => setRetry(e.target.value)}
                    />
                </div>
            </div>
            <div>
                <Button
                    onClick={save}
                    disabled={pending}
                    data-testid="paytr-save"
                >
                    {t('common.save')}
                </Button>
            </div>
        </div>
    );
}
