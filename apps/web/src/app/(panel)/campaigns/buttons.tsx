'use client';

import { useEffect, useId, useState } from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { useNumbers, useT } from '@/i18n/client';
import {
    assignedButtons,
    asksToRun,
    type ButtonAutomation,
} from '@/lib/button-automations';
import type { ActionResult, Schemas } from '@/lib/types';

/** What a button starts, and why it would not. */
function ButtonLine({ button: b }: { button: ButtonAutomation }) {
    const t = useT();
    const warning =
        b.state === 'inactive' ||
        b.state === 'deleted' ||
        b.state === 'button_missing'
            ? t(`campaigns.buttons.state.${b.state}`)
            : null;
    return (
        <li
            className="flex flex-wrap items-center gap-x-2 gap-y-1"
            data-testid="button-automation"
        >
            <Badge variant="outline">{b.button_text}</Badge>
            <ArrowRight className="size-3.5 text-muted-foreground" />
            <span className="min-w-0 truncate">{b.automation_name}</span>
            {warning && (
                <span className="flex items-center gap-1 text-xs text-warning">
                    <AlertTriangle className="size-3.5" /> {warning}
                </span>
            )}
        </li>
    );
}

export type LoadedButtons<T = object> = ActionResult<
    { buttons: ButtonAutomation[] } & T
>;

/** The buttons load() reads, again when key changes; undefined on the way. */
export function useButtons<T>(
    key: string | null,
    load: () => Promise<LoadedButtons<T>>,
): LoadedButtons<T> | undefined {
    const [found, setFound] = useState<{ key: string; r: LoadedButtons<T> }>();
    useEffect(() => {
        if (!key) return;
        let gone = false;
        void load().then((r) => {
            if (!gone) setFound({ key, r });
        });
        return () => {
            gone = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- key names what load reads
    }, [key]);
    return found && found.key === key ? found.r : undefined;
}

/** Whether a start waits for the answer about the buttons. */
export const needsAnswer = (
    loaded: LoadedButtons | undefined,
    value: boolean | null,
) => !!loaded?.ok && value === null && asksToRun(loaded.data.buttons);

/**
 * Before a campaign starts: which button starts which automation, and
 * whether they run for this campaign. Shows nothing without assignments.
 */
export function ButtonQuestion({
    loaded,
    value,
    onChange,
}: {
    loaded: LoadedButtons | undefined;
    value: boolean | null;
    /** Undefined: the answer was given and is only shown. */
    onChange?: (run: boolean) => void;
}) {
    const t = useT();
    const id = useId();
    if (!loaded) return <Skeleton className="h-10 w-full" />;
    if (!loaded.ok)
        return (
            <Alert data-testid="buttons-unread">
                <AlertTriangle />
                <AlertDescription>
                    {t('campaigns.buttons.unread')}
                </AlertDescription>
            </Alert>
        );
    const buttons = assignedButtons(loaded.data.buttons);
    if (!buttons.length) return null;
    return (
        <section
            className="space-y-3 rounded-lg border p-3 text-sm"
            aria-labelledby={id}
            data-testid="button-question"
        >
            <h3 id={id} className="font-medium">
                {t('campaigns.buttons.title')}
            </h3>
            <ul className="space-y-1.5">
                {buttons.map((b) => (
                    <ButtonLine key={b.button_text} button={b} />
                ))}
            </ul>
            {!onChange ? (
                <p className="text-muted-foreground">
                    {t(
                        value
                            ? 'campaigns.buttons.willRun'
                            : 'campaigns.buttons.willNotRun',
                    )}
                </p>
            ) : asksToRun(buttons) ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{t('campaigns.buttons.question')}</span>
                    <Segmented
                        aria-label={t('campaigns.buttons.question')}
                        value={value === null ? '' : value ? 'yes' : 'no'}
                        onValueChange={(v) => onChange(v === 'yes')}
                        options={[
                            { value: 'yes', label: t('campaigns.buttons.yes') },
                            { value: 'no', label: t('campaigns.buttons.no') },
                        ]}
                    />
                </div>
            ) : (
                <p className="text-muted-foreground">
                    {t('campaigns.buttons.noneCanRun')}
                </p>
            )}
        </section>
    );
}

/** How many people tapped each button and how many automations started. */
export function ButtonResults({ data }: { data: Schemas['CampaignButtons'] }) {
    const t = useT();
    const { number } = useNumbers();
    if (!data.frozen || !data.buttons.length) return null;
    return (
        <Card data-testid="button-results">
            <CardHeader>
                <CardTitle>{t('campaigns.buttons.results')}</CardTitle>
                <CardDescription>
                    {t(
                        data.run
                            ? 'campaigns.buttons.resultsOn'
                            : 'campaigns.buttons.resultsOff',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-muted-foreground">
                                <th className="py-1.5 pr-3 font-medium">
                                    {t('campaigns.buttons.button')}
                                </th>
                                <th className="py-1.5 pr-3 font-medium">
                                    {t('campaigns.buttons.automation')}
                                </th>
                                <th className="py-1.5 pr-3 text-right font-medium">
                                    {t('campaigns.buttons.pressed')}
                                </th>
                                <th className="py-1.5 text-right font-medium">
                                    {t('campaigns.buttons.started')}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.buttons.map((b) => (
                                <tr key={b.button_text} className="border-t">
                                    <td className="py-1.5 pr-3">
                                        {b.button_text}
                                    </td>
                                    <td className="py-1.5 pr-3">
                                        {b.automation_name ?? '—'}
                                        {(b.state === 'inactive' ||
                                            b.state === 'deleted') && (
                                            <span className="block text-xs text-muted-foreground">
                                                {t(
                                                    `campaigns.buttons.state.${b.state}`,
                                                )}
                                            </span>
                                        )}
                                    </td>
                                    <td
                                        className="py-1.5 pr-3 text-right tabular-nums"
                                        data-testid="button-pressed"
                                    >
                                        {number(b.pressed)}
                                    </td>
                                    <td
                                        className="py-1.5 text-right tabular-nums"
                                        data-testid="button-started"
                                    >
                                        {number(b.started)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    );
}
