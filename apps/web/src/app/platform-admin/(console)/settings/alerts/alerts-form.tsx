'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Send, TriangleAlert } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { TimezoneSelect } from '@/components/timezone-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { NumberField } from '@/components/ui/number-field';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import type { Schemas } from '@/lib/types';
import { EmptyState } from '../../admin-table';
import {
    sendTestAlertAction,
    updateAlertSettingsAction,
} from '../../../ops-actions';
import { ToneBadge } from '../../ops-ui';

type View = Schemas['AlertSettingsView'];
type Rule = Schemas['AlertRule'];
type Kind = Schemas['AlertEventKind'];
type Severity = Schemas['AlertSeverity'];
type Monitor = Schemas['MonitorSettings'];

const KINDS: Kind[] = [
    'component_down',
    'component_degraded',
    'component_recovered',
    'certificate_expiring',
    'backup_stale',
    'disk_low',
    'queue_backlog',
    'failed_jobs_spike',
    'payment_callback_failed',
    'error_new',
    'price_check',
];
const SEVERITIES: Severity[] = ['critical', 'warning', 'info'];
const URLS = [
    'app_url',
    'admin_url',
    'api_url',
    'hooks_url',
    'website_url',
] as const;
const THRESHOLDS = [
    ['failure_threshold', 1, 10],
    ['recovery_threshold', 1, 10],
    ['queue_backlog', 1, 10_000_000],
    ['failed_jobs_spike', 1, 1_000_000],
    ['cert_warn_days', 1, 90],
    ['backup_stale_hours', 1, 720],
    ['disk_free_percent', 1, 90],
] as const;

const lines = (s: string) =>
    s
        .split(/[\n,]/)
        .map((x) => x.trim())
        .filter(Boolean);

export function AlertSettingsForm({
    settings: s,
    events,
    defaultTestTo,
}: {
    settings: View;
    events: Schemas['AlertEvent'][];
    defaultTestTo: string;
}) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const form = useRef<HTMLFormElement>(null);
    const [pending, start] = useTransition();
    const [recipients, setRecipients] = useState(s.recipients.join('\n'));
    const [cooldown, setCooldown] = useState<number | null>(s.cooldown_minutes);
    const [quiet, setQuiet] = useState(s.quiet_hours);
    const [rules, setRules] = useState<Rule[]>(() =>
        KINDS.map(
            (event) =>
                s.rules.find((r) => r.event === event) ?? {
                    event,
                    enabled: true,
                    severity: 'warning',
                },
        ),
    );
    const [monitor, setMonitor] = useState<Monitor>(s.monitor);
    const [certHosts, setCertHosts] = useState(
        (s.monitor.cert_hosts ?? []).join('\n'),
    );
    const [testTo, setTestTo] = useState(defaultTestTo);

    const setRule = (event: Kind, patch: Partial<Rule>) =>
        setRules((x) =>
            x.map((r) => (r.event === event ? { ...r, ...patch } : r)),
        );
    const save = () =>
        start(async () => {
            const tz =
                (form.current
                    ? String(new FormData(form.current).get('timezone') ?? '')
                    : '') || quiet.timezone;
            const body: Schemas['AlertSettings'] = {
                recipients: lines(recipients),
                cooldown_minutes: cooldown ?? 30,
                quiet_hours: { ...quiet, timezone: tz },
                rules,
                monitor: { ...monitor, cert_hosts: lines(certHosts) },
            };
            if (notify(await updateAlertSettingsAction(body))) router.refresh();
        });
    const test = () =>
        start(async () => {
            const r = await sendTestAlertAction(testTo.trim());
            if (!notify(r)) return;
            const outcome = t(`ops.alerts.outcome.${r.data.outcome}`);
            const msg = t('ops.alerts.testOutcome', { outcome });
            if (r.data.outcome === 'sent') toast.success(msg);
            else toast.warning(msg);
            router.refresh();
        });

    return (
        <div className="grid gap-6" data-testid="alerts">
            {!s.sender_configured && (
                <Alert variant="destructive" data-testid="no-sender">
                    <TriangleAlert />
                    <AlertDescription>
                        {t('ops.alerts.noSender')}{' '}
                        <Link
                            href="/settings/notifications"
                            className="underline"
                        >
                            {t('ops.alerts.noSenderLink')}
                        </Link>
                    </AlertDescription>
                </Alert>
            )}
            <form
                ref={form}
                className="grid gap-6"
                onSubmit={(e) => {
                    e.preventDefault();
                    save();
                }}
            >
                <div className="grid gap-6 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>
                                {t('ops.alerts.recipientsTitle')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <div className="grid gap-2">
                                <Label htmlFor="al-recipients">
                                    {t('ops.alerts.recipients')}
                                </Label>
                                <Textarea
                                    id="al-recipients"
                                    rows={4}
                                    value={recipients}
                                    placeholder="ops@example.com"
                                    onChange={(e) =>
                                        setRecipients(e.target.value)
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('ops.alerts.recipientsHint')}{' '}
                                    {!recipients.trim() &&
                                        t('ops.alerts.recipientsEmpty')}
                                </p>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="al-cooldown">
                                    {t('ops.alerts.cooldown')}
                                </Label>
                                <NumberField
                                    id="al-cooldown"
                                    aria-label={t('ops.alerts.cooldown')}
                                    value={cooldown}
                                    min={1}
                                    max={1440}
                                    onValueChange={setCooldown}
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('ops.alerts.cooldownHint')}
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('ops.alerts.quietTitle')}</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <label className="flex items-center gap-3 text-sm">
                                <Switch
                                    checked={quiet.enabled}
                                    onCheckedChange={(enabled) =>
                                        setQuiet({ ...quiet, enabled })
                                    }
                                    aria-label={t('ops.alerts.quietEnabled')}
                                />
                                {t('ops.alerts.quietEnabled')}
                            </label>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-2">
                                    <Label htmlFor="al-quiet-start">
                                        {t('ops.alerts.quietStart')}
                                    </Label>
                                    <TimeSelect
                                        id="al-quiet-start"
                                        value={quiet.start}
                                        onChange={(start) =>
                                            setQuiet({ ...quiet, start })
                                        }
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="al-quiet-end">
                                        {t('ops.alerts.quietEnd')}
                                    </Label>
                                    <TimeSelect
                                        id="al-quiet-end"
                                        value={quiet.end}
                                        onChange={(end) =>
                                            setQuiet({ ...quiet, end })
                                        }
                                    />
                                </div>
                            </div>
                            <TimezoneSelect
                                name="timezone"
                                label={t('ops.alerts.timezone')}
                                defaultValue={quiet.timezone || 'UTC'}
                            />
                        </CardContent>
                    </Card>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>{t('ops.alerts.rulesTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('ops.alerts.rule.event')}
                                    </TableHead>
                                    <TableHead>
                                        {t('ops.alerts.rule.enabled')}
                                    </TableHead>
                                    <TableHead>
                                        {t('ops.alerts.rule.severity')}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rules.map((r) => (
                                    <TableRow
                                        key={r.event}
                                        data-testid={`rule-${r.event}`}
                                    >
                                        <TableCell>
                                            {t(`ops.alerts.events.${r.event}`)}
                                        </TableCell>
                                        <TableCell>
                                            <Switch
                                                checked={r.enabled}
                                                aria-label={t(
                                                    `ops.alerts.events.${r.event}`,
                                                )}
                                                onCheckedChange={(enabled) =>
                                                    setRule(r.event, {
                                                        enabled,
                                                    })
                                                }
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                value={r.severity}
                                                onValueChange={(v) =>
                                                    setRule(r.event, {
                                                        severity: v as Severity,
                                                    })
                                                }
                                            >
                                                <SelectTrigger
                                                    className="w-36"
                                                    aria-label={t(
                                                        'ops.alerts.rule.severity',
                                                    )}
                                                >
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {SEVERITIES.map((v) => (
                                                        <SelectItem
                                                            key={v}
                                                            value={v}
                                                        >
                                                            {t(
                                                                `ops.alerts.severity.${v}`,
                                                            )}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>{t('ops.alerts.monitorTitle')}</CardTitle>
                        <CardDescription>
                            {t('ops.alerts.monitorDescription')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {URLS.map((k) => (
                                <div key={k} className="grid gap-2">
                                    <Label htmlFor={`al-${k}`}>
                                        {t(`ops.alerts.targets.${k}`)}
                                    </Label>
                                    <Input
                                        id={`al-${k}`}
                                        type="url"
                                        maxLength={500}
                                        value={monitor[k] ?? ''}
                                        placeholder={s.defaults[k] ?? ''}
                                        onChange={(e) =>
                                            setMonitor({
                                                ...monitor,
                                                [k]: e.target.value,
                                            })
                                        }
                                    />
                                </div>
                            ))}
                            <div className="grid gap-2">
                                <Label htmlFor="al-cert-hosts">
                                    {t('ops.alerts.targets.cert_hosts')}
                                </Label>
                                <Textarea
                                    id="al-cert-hosts"
                                    rows={3}
                                    value={certHosts}
                                    placeholder={(
                                        s.defaults.cert_hosts ?? []
                                    ).join('\n')}
                                    onChange={(e) =>
                                        setCertHosts(e.target.value)
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    {t('ops.alerts.targets.certHostsHint')}
                                </p>
                            </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                            {THRESHOLDS.map(([k, min, max]) => (
                                <div key={k} className="grid gap-2">
                                    <Label htmlFor={`al-${k}`}>
                                        {t(
                                            `ops.alerts.thresholds.${k}` as MessageKey,
                                        )}
                                    </Label>
                                    <NumberField
                                        id={`al-${k}`}
                                        aria-label={t(
                                            `ops.alerts.thresholds.${k}` as MessageKey,
                                        )}
                                        value={monitor[k] ?? null}
                                        allowEmpty
                                        min={min}
                                        max={max}
                                        onValueChange={(n) =>
                                            setMonitor({
                                                ...monitor,
                                                [k]: n ?? undefined,
                                            })
                                        }
                                    />
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
                <div>
                    <Button type="submit" disabled={pending}>
                        {t('ops.alerts.save')}
                    </Button>
                </div>
            </form>

            <Card>
                <CardHeader>
                    <CardTitle>{t('ops.alerts.testTitle')}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-end gap-3">
                    <div className="grid min-w-64 flex-1 gap-2">
                        <Label htmlFor="al-test-to">
                            {t('ops.alerts.testTo')}
                        </Label>
                        <Input
                            id="al-test-to"
                            type="email"
                            value={testTo}
                            onChange={(e) => setTestTo(e.target.value)}
                        />
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        onClick={test}
                    >
                        <Send />
                        {t('ops.alerts.testSend')}
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t('ops.alerts.eventsTitle')}</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                    {events.length === 0 ? (
                        <EmptyState title={t('ops.alerts.eventsEmpty')} />
                    ) : (
                        <Table data-testid="alert-events">
                            <TableHeader>
                                <TableRow>
                                    {(
                                        [
                                            'time',
                                            'title',
                                            'severity',
                                            'outcome',
                                            'recipients',
                                        ] as const
                                    ).map((c) => (
                                        <TableHead key={c}>
                                            {t(`ops.alerts.columns.${c}`)}
                                        </TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {events.map((e) => (
                                    <TableRow key={e.id}>
                                        <TableCell className="whitespace-nowrap">
                                            {fmt(e.created_at)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="font-medium">
                                                {e.title}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {KINDS.includes(
                                                    e.kind as Kind,
                                                ) || e.kind === 'test'
                                                    ? t(
                                                          `ops.alerts.events.${e.kind}` as MessageKey,
                                                      )
                                                    : e.kind}
                                                {e.recovered &&
                                                    ` · ${t('ops.alerts.recovered')}`}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <ToneBadge level={e.severity}>
                                                {t(
                                                    `ops.alerts.severity.${e.severity}`,
                                                )}
                                            </ToneBadge>
                                        </TableCell>
                                        <TableCell>
                                            <ToneBadge
                                                level={e.outcome}
                                                data-testid="alert-outcome"
                                            >
                                                {t(
                                                    `ops.alerts.outcome.${e.outcome}`,
                                                )}
                                            </ToneBadge>
                                        </TableCell>
                                        <TableCell>{e.recipients}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

/** Every half hour of the day, plus the saved value if it is in between. */
function TimeSelect({
    id,
    value,
    onChange,
}: {
    id: string;
    value: string;
    onChange: (v: string) => void;
}) {
    const options = Array.from({ length: 48 }, (_, i) => {
        const h = String(Math.floor(i / 2)).padStart(2, '0');
        return `${h}:${i % 2 ? '30' : '00'}`;
    });
    if (value && !options.includes(value)) options.push(value);
    options.sort();
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger id={id}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {options.map((o) => (
                    <SelectItem key={o} value={o}>
                        {o}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
