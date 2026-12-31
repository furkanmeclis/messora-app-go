'use client';

import { useState, useTransition } from 'react';
import { Quote } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { withdrawPermissionAction } from '@/components/feedback/actions';
import { FrequencyField } from '@/components/feedback/frequency';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { moduleName } from '@/lib/feedback-modules';
import type { Schemas } from '@/lib/types';

type Permission = Schemas['FeedbackPermission'];

/** How often Messora asks, and the texts it may publish. */
export function FeedbackCard({
    state,
    permissions,
}: {
    state: Schemas['FeedbackState'];
    permissions: Permission[];
}) {
    const t = useT();
    const ask = useConfirm();
    const [frequency, setFrequency] = useState(state.frequency);
    const [pending, start] = useTransition();
    const withdraw = async (id: string) => {
        if (
            !(await ask({
                title: t('feedback.settings.withdrawTitle'),
                description: t('feedback.settings.withdrawBody'),
                confirmLabel: t('feedback.settings.withdraw'),
            }))
        )
            return;
        start(async () => {
            notify(await withdrawPermissionAction(id));
        });
    };
    const status = (p: Permission) =>
        p.withdrawn_at
            ? p.published
                ? t('feedback.settings.leaving')
                : t('feedback.settings.withdrawn')
            : p.published
              ? t('feedback.settings.published')
              : t('feedback.settings.waiting');
    return (
        <Card id="feedback" data-testid="feedback-settings">
            <CardHeader>
                <CardTitle>{t('feedback.settings.title')}</CardTitle>
                <CardDescription>
                    {t('feedback.settings.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                {state.enabled && (
                    <>
                        <FrequencyField
                            value={frequency}
                            onChange={setFrequency}
                        />
                        <p className="text-xs text-muted-foreground">
                            {t('feedback.settings.usage')}
                        </p>
                    </>
                )}
                {permissions.length > 0 && (
                    <div className="grid gap-2">
                        <h3 className="text-sm font-medium">
                            {t('feedback.settings.permissions')}
                        </h3>
                        <ul className="grid gap-2">
                            {permissions.map((p) => (
                                <li
                                    key={p.id}
                                    className="flex flex-wrap items-start gap-3 rounded-lg border p-3"
                                    data-testid="feedback-permission"
                                >
                                    <Quote className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                    <div className="grid min-w-0 flex-1 basis-56 gap-1">
                                        <p className="text-sm break-words whitespace-pre-line">
                                            {p.text ||
                                                t('feedback.settings.listing', {
                                                    company: p.shown_company,
                                                })}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {[
                                                p.kind === 'listing'
                                                    ? t(
                                                          'feedback.settings.listing',
                                                          {
                                                              company:
                                                                  p.shown_company,
                                                          },
                                                      )
                                                    : p.module
                                                      ? moduleName(t, p.module)
                                                      : t(
                                                            'feedback.panel.general',
                                                        ),
                                                p.kind === 'quote' &&
                                                    t(
                                                        `feedback.publish.display.${p.display}`,
                                                    ),
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </p>
                                        <Badge
                                            variant="outline"
                                            className="w-fit whitespace-normal"
                                        >
                                            {status(p)}
                                        </Badge>
                                    </div>
                                    {!p.withdrawn_at && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={pending}
                                            onClick={() => void withdraw(p.id)}
                                        >
                                            {t('feedback.settings.withdraw')}
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
