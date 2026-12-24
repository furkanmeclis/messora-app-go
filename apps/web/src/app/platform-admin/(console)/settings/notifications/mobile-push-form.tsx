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
import { updateMobilePushAction } from '../../../mobile-push-actions';
import { OnBadge } from './on-badge';

export function MobilePushForm({
    config,
}: {
    config: Schemas['PlatformMobilePush'];
}) {
    const t = useT();
    const [cfg, setCfg] = useState(config);
    const [enabled, setEnabled] = useState(config.enabled);
    const [token, setToken] = useState('');
    const [pending, start] = useTransition();
    const save = (body: Schemas['PlatformMobilePushInput']) =>
        start(async () => {
            const res = await updateMobilePushAction(body);
            if (!res.ok) return void toast.error(res.message);
            toast.success(res.message);
            setCfg(res.data);
            setToken('');
        });
    return (
        <Card
            id="mobile-push"
            className="scroll-mt-20"
            data-testid="mobile-push"
        >
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    {t('notifications.mobileAdmin.title')}
                    <OnBadge on={cfg.enabled} />
                </CardTitle>
                <CardDescription>
                    {t('notifications.mobileAdmin.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                <label className="flex items-center gap-3 text-sm font-medium">
                    <Switch
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        data-testid="mobile-push-enabled"
                    />
                    {t('notifications.mobileAdmin.enabled')}
                </label>
                <div className="grid gap-1.5">
                    <Label htmlFor="expo-token">
                        {t('notifications.mobileAdmin.accessToken')}
                    </Label>
                    <Input
                        id="expo-token"
                        type="password"
                        value={token}
                        placeholder={
                            cfg.access_token_set ? '••••••••' : undefined
                        }
                        onChange={(e) => setToken(e.target.value)}
                        autoComplete="new-password"
                    />
                    <p className="text-xs text-muted-foreground">
                        {cfg.access_token_set
                            ? t('notifications.mobileAdmin.tokenSet')
                            : t('notifications.mobileAdmin.tokenUnset')}{' '}
                        {t('notifications.mobileAdmin.accessTokenHint')}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        onClick={() =>
                            save({
                                enabled,
                                ...(token.trim()
                                    ? { access_token: token.trim() }
                                    : {}),
                            })
                        }
                        disabled={pending}
                    >
                        {t('notifications.prefs.save')}
                    </Button>
                    {cfg.access_token_set && (
                        <Button
                            variant="ghost"
                            className="text-destructive"
                            disabled={pending}
                            onClick={() =>
                                save({ enabled, clear_access_token: true })
                            }
                        >
                            {t('notifications.mobileAdmin.clearToken')}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
