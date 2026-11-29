'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateMobilePushAction } from '../../../mobile-push-actions';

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
        <Card className="max-w-2xl">
            <CardContent className="grid gap-5 pt-6">
                <label className="flex items-start gap-3 text-sm">
                    <Switch
                        checked={enabled}
                        onCheckedChange={setEnabled}
                        data-testid="mobile-push-enabled"
                    />
                    <span>
                        <span className="font-medium">
                            {t('notifications.mobileAdmin.enabled')}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                            {t('notifications.mobileAdmin.enabledHint')}
                        </span>
                    </span>
                </label>
                <div className="grid gap-1.5">
                    <Label htmlFor="expo-token">
                        {t('notifications.mobileAdmin.token')}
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
                            : t('notifications.mobileAdmin.tokenUnset')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {t('notifications.mobileAdmin.tokenHint')}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        disabled={pending}
                        onClick={() =>
                            save({
                                enabled,
                                ...(token.trim()
                                    ? { access_token: token.trim() }
                                    : {}),
                            })
                        }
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
