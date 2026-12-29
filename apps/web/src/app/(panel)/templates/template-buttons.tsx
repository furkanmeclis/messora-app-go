'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/i18n/client';
import type { Schemas, Template } from '@/lib/types';
import { loadTemplateButtons, setTemplateButtonAction } from './actions';

const NONE = 'none';

type Component = {
    type?: string;
    buttons?: { type?: string }[];
    cards?: { components?: Component[] }[];
};

/** Whether the template has a quick reply button, on a card too. */
export function hasQuickReply(components: unknown): boolean {
    return (Array.isArray(components) ? (components as Component[]) : []).some(
        (c) =>
            c.buttons?.some((b) => b.type?.toUpperCase() === 'QUICK_REPLY') ||
            c.cards?.some((card) => hasQuickReply(card.components)),
    );
}

/** The automation each quick reply button starts in campaigns. */
export function TemplateButtons({
    template: tpl,
    manage,
    title,
}: {
    template: Template;
    manage: boolean;
    title: string;
}) {
    const t = useT();
    const [data, setData] = useState<Schemas['TemplateButtons'] | null>(null);
    const [failed, setFailed] = useState('');
    const [again, setAgain] = useState(0);
    const [pending, startTransition] = useTransition();
    const id = tpl.id;
    // Read again when an edit may have changed the buttons.
    const version = JSON.stringify(tpl.components);
    useEffect(() => {
        let gone = false;
        void loadTemplateButtons(id).then((r) => {
            if (gone) return;
            if (r.ok) setData(r.data);
            setFailed(r.ok ? '' : r.message);
        });
        return () => {
            gone = true;
        };
    }, [id, version, again]);
    const assign = useCallback(
        (text: string, automation: string | null) =>
            startTransition(async () => {
                const r = await setTemplateButtonAction(id, text, automation);
                if (r.ok) setData(r.data);
                notify(r);
            }),
        [id],
    );
    // Without buttons there is nothing to say, unless something is left over.
    if (!data?.buttons.length && !hasQuickReply(tpl.components)) return null;
    return (
        <section className="space-y-2" data-testid="template-buttons">
            <h3 className="text-sm font-medium">{title}</h3>
            <p className="text-xs text-muted-foreground">
                {t('templates.buttonAutomations.hint')}
            </p>
            {failed ? (
                <Alert variant="destructive">
                    <AlertTriangle />
                    <AlertDescription>
                        <p>{failed}</p>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAgain((n) => n + 1)}
                        >
                            <RefreshCw /> {t('common.retry')}
                        </Button>
                    </AlertDescription>
                </Alert>
            ) : !data ? (
                <Skeleton className="h-16 w-full" />
            ) : (
                <ul className="space-y-3">
                    {data.buttons.map((b) => (
                        <li
                            key={b.button_text}
                            className="space-y-1"
                            data-testid="template-button"
                        >
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline">{b.button_text}</Badge>
                                {!manage || !data.automations ? (
                                    <span className="text-sm">
                                        {b.automation_name ??
                                            t(
                                                'templates.buttonAutomations.none',
                                            )}
                                    </span>
                                ) : b.state === 'button_missing' ? (
                                    <>
                                        <span className="text-sm">
                                            {b.automation_name}
                                        </span>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={pending}
                                            onClick={() =>
                                                assign(b.button_text, null)
                                            }
                                        >
                                            {t(
                                                'templates.buttonAutomations.remove',
                                            )}
                                        </Button>
                                    </>
                                ) : (
                                    <Select
                                        value={b.automation_id ?? NONE}
                                        disabled={pending}
                                        onValueChange={(v) =>
                                            assign(
                                                b.button_text,
                                                v === NONE ? null : v,
                                            )
                                        }
                                    >
                                        <SelectTrigger
                                            className="min-w-48 flex-1"
                                            aria-label={t(
                                                'templates.buttonAutomations.choose',
                                                { button: b.button_text },
                                            )}
                                        >
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value={NONE}>
                                                {t(
                                                    'templates.buttonAutomations.none',
                                                )}
                                            </SelectItem>
                                            {data.automations.map((a) => (
                                                <SelectItem
                                                    key={a.id}
                                                    value={a.id}
                                                >
                                                    {a.active
                                                        ? a.name
                                                        : t(
                                                              'templates.buttonAutomations.off',
                                                              { name: a.name },
                                                          )}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </div>
                            {(b.state === 'inactive' ||
                                b.state === 'deleted' ||
                                b.state === 'button_missing') && (
                                <p
                                    className="flex items-center gap-1.5 text-xs text-warning"
                                    data-testid="template-button-warning"
                                >
                                    <AlertTriangle className="size-3.5 shrink-0" />
                                    {t(
                                        `templates.buttonAutomations.state.${b.state}`,
                                        { name: b.automation_name ?? '' },
                                    )}
                                    {b.state === 'deleted' && manage && (
                                        <Button
                                            size="sm"
                                            variant="link"
                                            className="h-auto p-0 text-xs"
                                            disabled={pending}
                                            onClick={() =>
                                                assign(b.button_text, null)
                                            }
                                        >
                                            {t(
                                                'templates.buttonAutomations.remove',
                                            )}
                                        </Button>
                                    )}
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
