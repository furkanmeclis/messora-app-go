'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { NumberField } from '@/components/ui/number-field';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { saveWaitingAlertsAction } from '../actions';
import { Row, Section } from '../section';

type Alerts = Schemas['WaitingAlerts'];

const RULES = [
    { id: 'waiting', on: 'waiting_enabled', minutes: 'waiting_minutes' },
    { id: 'untaken', on: 'unassigned_enabled', minutes: 'unassigned_minutes' },
] as const;
const TEXT = {
    waiting: ['notifications.waiting.late', 'notifications.waiting.lateHint'],
    untaken: [
        'notifications.waiting.untaken',
        'notifications.waiting.untakenHint',
    ],
} as const;

/** After how long the team hears of a customer who waits. */
export function WaitingAlertsForm({
    alerts,
    readOnly,
}: {
    alerts: Alerts;
    readOnly: boolean;
}) {
    const t = useT();
    const [saved, setSaved] = useState(alerts);
    const [v, setV] = useState(alerts);
    const [saving, start] = useTransition();
    const save = () => {
        start(async () => {
            const r = await saveWaitingAlertsAction(v);
            if (notify(r)) {
                setSaved(r.data);
                setV(r.data);
            }
        });
    };
    return (
        <Section
            id="waiting"
            className="max-w-5xl"
            title={t('notifications.waiting.title')}
            description={t('notifications.waiting.description')}
            readOnly={readOnly}
            dirty={JSON.stringify(v) !== JSON.stringify(saved)}
            saving={saving}
            onSave={save}
            onReset={() => setV(saved)}
        >
            {RULES.map((r) => {
                const [label, hint] = TEXT[r.id];
                return (
                    <Row key={r.id} label={t(label)} hint={t(hint)}>
                        <div className="flex flex-wrap items-center gap-3">
                            <Switch
                                checked={v[r.on]}
                                disabled={readOnly}
                                onCheckedChange={(on) =>
                                    setV((p) => ({ ...p, [r.on]: on }))
                                }
                                aria-label={t(label)}
                                data-testid={`${r.id}-enabled`}
                            />
                            <NumberField
                                min={5}
                                max={1440}
                                className="w-32"
                                disabled={
                                    readOnly || (r.id === 'untaken' && !v[r.on])
                                }
                                aria-label={`${t(label)}: ${t('notifications.waiting.after')}`}
                                value={v[r.minutes]}
                                onValueChange={(n) =>
                                    n !== null &&
                                    setV((p) => ({ ...p, [r.minutes]: n }))
                                }
                            />
                            <span className="text-sm text-muted-foreground">
                                {t('notifications.waiting.minutes')}
                            </span>
                        </div>
                    </Row>
                );
            })}
        </Section>
    );
}
