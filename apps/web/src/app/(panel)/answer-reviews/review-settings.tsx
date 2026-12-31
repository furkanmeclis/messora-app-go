'use client';

import { useTransition } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { AnswerReviewState } from '@/lib/answer-reviews';
import { setAnswerReviewsAction } from './actions';

/** The company's two switches. Both are off until somebody switches them on,
 * and switching on says first that the text is a draft. */
export function ReviewSettings({ state }: { state: AnswerReviewState }) {
    const t = useT();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const set = (enabled: boolean, managers: boolean) =>
        start(async () => {
            const more = (enabled && !state.enabled) || managers;
            if (
                more &&
                !(await ask({
                    title: managers
                        ? t('answerReviews.settings.confirmManagers')
                        : t('answerReviews.settings.confirmOn'),
                    description: t('answerReviews.settings.legal'),
                    confirmLabel: t('answerReviews.settings.confirm'),
                }))
            )
                return;
            notify(await setAnswerReviewsAction(enabled, managers, more));
        });
    return (
        <Card>
            <CardContent className="grid gap-5">
                <Alert>
                    <TriangleAlert className="text-amber-600" />
                    <AlertDescription>
                        {t('answerReviews.settings.legal')}
                    </AlertDescription>
                </Alert>
                {!state.available && (
                    <Alert>
                        <AlertDescription>
                            {state.needs_permit
                                ? t('answerReviews.settings.region')
                                : t('answerReviews.settings.unavailable')}
                        </AlertDescription>
                    </Alert>
                )}
                <Row
                    id="answer-reviews-on"
                    label={t('answerReviews.settings.enabled')}
                    hint={t('answerReviews.settings.enabledHint')}
                    checked={state.enabled}
                    disabled={busy || !state.available}
                    onChange={(v) => set(v, false)}
                />
                <Row
                    id="answer-reviews-managers"
                    label={t('answerReviews.settings.managers')}
                    hint={t('answerReviews.settings.managersHint')}
                    checked={state.managers}
                    disabled={busy || !state.enabled}
                    onChange={(v) => set(true, v)}
                />
                <p className="text-sm text-muted-foreground">
                    {t('answerReviews.settings.credits')}
                </p>
            </CardContent>
        </Card>
    );
}

function Row({
    id,
    label,
    hint,
    checked,
    disabled,
    onChange,
}: {
    id: string;
    label: string;
    hint: string;
    checked: boolean;
    disabled: boolean;
    onChange: (v: boolean) => void;
}) {
    return (
        <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
                <Label htmlFor={id}>{label}</Label>
                <p id={`${id}-hint`} className="text-sm text-muted-foreground">
                    {hint}
                </p>
            </div>
            <Switch
                id={id}
                checked={checked}
                disabled={disabled}
                aria-describedby={`${id}-hint`}
                onCheckedChange={onChange}
            />
        </div>
    );
}
