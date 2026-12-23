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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateWebPushAction } from '../../../web-push-actions';
import { OnBadge } from './on-badge';

export function WebPushForm({
    config,
}: {
    config: Schemas['PlatformWebPush'];
}) {
    const t = useT();
    const [cfg, setCfg] = useState(config);
    const [enabled, setEnabled] = useState(config.enabled);
    const [subject, setSubject] = useState(
        config.subject || 'mailto:destek@messora.tech',
    );
    const [regenerate, setRegenerate] = useState(false);
    const [pending, start] = useTransition();
    const save = () =>
        start(async () => {
            const res = await updateWebPushAction({
                enabled,
                subject,
                regenerate_keys: regenerate,
            });
            if (!res.ok) return void toast.error(res.message);
            toast.success(res.message);
            setCfg(res.data);
            setRegenerate(false);
        });
    return (
        <Card id="web-push" className="scroll-mt-20" data-testid="web-push">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    {t('notifications.admin.title')}
                    <OnBadge on={cfg.enabled} />
                </CardTitle>
                <CardDescription>
                    {t('notifications.admin.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                <label className="flex items-center gap-3 text-sm font-medium">
                    <Switch checked={enabled} onCheckedChange={setEnabled} />
                    {t('notifications.admin.enabled')}
                </label>
                <div className="grid gap-1.5">
                    <Label htmlFor="vapid-subject">
                        {t('notifications.admin.subject')}
                    </Label>
                    <Input
                        id="vapid-subject"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                        {t('notifications.admin.subjectHint')}
                    </p>
                </div>
                <div className="grid gap-1.5">
                    <Label>{t('notifications.admin.publicKey')}</Label>
                    {cfg.configured ? (
                        <code className="rounded-lg bg-muted px-3 py-2 text-xs break-all">
                            {cfg.public_key}
                        </code>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            {t('notifications.admin.notConfigured')}
                        </p>
                    )}
                </div>
                {cfg.configured && (
                    <label className="flex items-start gap-3 text-sm">
                        <Switch
                            checked={regenerate}
                            onCheckedChange={setRegenerate}
                        />
                        <span>
                            {t('notifications.admin.regenerate')}
                            <span className="block text-xs text-muted-foreground">
                                {t('notifications.admin.regenerateHint')}
                            </span>
                        </span>
                    </label>
                )}
                <div>
                    <Button onClick={save} disabled={pending}>
                        {t('notifications.prefs.save')}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
