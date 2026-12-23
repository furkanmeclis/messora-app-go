'use client';

import { useState, useTransition } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { NumberField } from '@/components/ui/number-field';
import { Slider } from '@/components/ui/slider';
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
import { useLocale, useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Row, Section } from '../../settings/section';
import {
    rotateClassifierSecretAction,
    saveClassifierAction,
    testClassifierAction,
} from '../actions';

type Classifier = Schemas['DepartmentClassifier'];
type Mode = Classifier['mode'];

/** A department code that copies itself when pressed. */
function CopyCode({ code }: { code: string }) {
    const t = useT();
    return (
        <button
            type="button"
            title={t('departments.classifier.copy')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 font-mono text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => {
                void navigator.clipboard.writeText(code);
                notify({
                    ok: true,
                    data: undefined,
                    message: t('departments.classifier.copied'),
                });
            }}
        >
            {code} <Copy className="size-3 text-muted-foreground" />
        </button>
    );
}

const formOf = (c: Classifier) => ({
    url: c.url,
    mode: c.mode,
    timeout: c.timeout_ms / 1000,
    wait: c.wait_seconds,
    send_phone: c.send_phone,
    fields: c.contact_fields.join(', '),
});

/** The external classifier screen. */
export function ClassifierClient({
    classifier,
    calls,
    departments,
    webhookAvailable,
}: {
    classifier: Classifier;
    calls: Schemas['DepartmentClassifierCall'][];
    departments: Schemas['Department'][];
    webhookAvailable: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const ask = useConfirm();
    const [server, setServer] = useState(classifier);
    const [f, setF] = useState(() => formOf(classifier));
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [secret, setSecret] = useState<string | null>(null);
    const [sample, setSample] = useState('');
    const [result, setResult] = useState<
        Schemas['DepartmentClassifierTestResult'] | null
    >(null);
    const [busy, start] = useTransition();
    const dirty = JSON.stringify(f) !== JSON.stringify(formOf(server));
    const names = new Map(departments.map((d) => [d.id, d.name]));

    const save = () =>
        start(async () => {
            const r = await saveClassifierAction({
                url: f.url.trim(),
                mode: f.mode,
                timeout_ms: Math.round(f.timeout * 1000),
                wait_seconds: f.wait,
                send_phone: f.send_phone,
                contact_fields: f.fields
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
            });
            setErrors(r.ok ? {} : (r.fieldErrors ?? {}));
            if (notify(r)) {
                setServer(r.data);
                setF(formOf(r.data));
            }
        });
    const rotate = () =>
        start(async () => {
            if (
                server.secret_set &&
                !(await ask({
                    title: t('departments.classifier.rotate'),
                    destructive: true,
                }))
            )
                return;
            const r = await rotateClassifierSecretAction();
            if (notify(r)) {
                setSecret(r.data.secret);
                setServer(r.data.classifier);
            }
        });
    const test = () =>
        start(async () => {
            const r = await testClassifierAction({ text: sample });
            if (notify(r)) setResult(r.data);
        });

    return (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0 space-y-6">
                <Section
                    title={t('departments.classifier.connection')}
                    dirty={dirty}
                    saving={busy}
                    onSave={save}
                    onReset={() => {
                        setF(formOf(server));
                        setErrors({});
                    }}
                >
                    <Row label={t('departments.classifier.url')}>
                        <Input
                            value={f.url}
                            maxLength={2048}
                            placeholder="https://"
                            onChange={(e) =>
                                setF((x) => ({ ...x, url: e.target.value }))
                            }
                        />
                        {errors.url && (
                            <p className="text-sm text-destructive">
                                {errors.url}
                            </p>
                        )}
                    </Row>
                    <Row label={t('departments.classifier.mode')}>
                        <RadioCards
                            value={f.mode}
                            aria-label={t('departments.classifier.mode')}
                            onValueChange={(v) =>
                                setF((x) => ({ ...x, mode: v as Mode }))
                            }
                        >
                            <RadioCard value="direct">
                                {t('departments.classifier.modes.direct')}
                            </RadioCard>
                            <RadioCard
                                value="webhook"
                                disabled={!webhookAvailable}
                            >
                                {t('departments.classifier.modes.webhook')}
                            </RadioCard>
                        </RadioCards>
                        {!webhookAvailable && (
                            <p className="text-xs text-muted-foreground">
                                {t('departments.classifier.webhookUnavailable')}
                            </p>
                        )}
                        {errors.mode && (
                            <p className="text-sm text-destructive">
                                {errors.mode}
                            </p>
                        )}
                    </Row>
                    {f.mode === 'direct' ? (
                        <Row label={t('departments.classifier.timeout')}>
                            <div className="flex items-center gap-3">
                                <Slider
                                    className="w-56"
                                    min={0.5}
                                    max={5}
                                    step={0.5}
                                    value={[f.timeout]}
                                    onValueChange={([v]) =>
                                        setF((x) => ({
                                            ...x,
                                            timeout: v ?? x.timeout,
                                        }))
                                    }
                                />
                                <span className="text-sm tabular-nums">
                                    {f.timeout} s
                                </span>
                            </div>
                        </Row>
                    ) : (
                        <Row label={t('departments.classifier.wait')}>
                            <NumberField
                                className="w-28"
                                min={10}
                                max={300}
                                value={f.wait}
                                onValueChange={(n) =>
                                    setF((x) => ({ ...x, wait: n ?? 60 }))
                                }
                            />
                        </Row>
                    )}
                    <label className="flex items-center justify-between gap-4 rounded-xl border p-3 text-sm">
                        {t('departments.classifier.sendPhone')}
                        <Switch
                            checked={f.send_phone}
                            onCheckedChange={(on) =>
                                setF((x) => ({ ...x, send_phone: on }))
                            }
                        />
                    </label>
                    <Row
                        label={t('departments.classifier.sendFields')}
                        hint={t('departments.classifier.sendFieldsHint')}
                    >
                        <Input
                            value={f.fields}
                            onChange={(e) =>
                                setF((x) => ({ ...x, fields: e.target.value }))
                            }
                        />
                    </Row>
                </Section>
                <Section title={t('departments.classifier.calls')}>
                    {calls.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('departments.classifier.noCalls')}
                        </p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>
                                        {t('departments.classifier.time')}
                                    </TableHead>
                                    <TableHead>
                                        {t('departments.classifier.mode')}
                                    </TableHead>
                                    <TableHead>
                                        {t('departments.classifier.result')}
                                    </TableHead>
                                    <TableHead className="text-right">
                                        ms
                                    </TableHead>
                                    <TableHead>
                                        {t('departments.transfer.department')}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {calls.map((c) => (
                                    <TableRow key={c.id}>
                                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                                            {new Date(
                                                c.created_at,
                                            ).toLocaleString(locale)}
                                        </TableCell>
                                        <TableCell>{c.mode}</TableCell>
                                        <TableCell>
                                            <Badge
                                                variant={
                                                    c.outcome === 'ok'
                                                        ? 'secondary'
                                                        : 'destructive'
                                                }
                                            >
                                                {c.outcome}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {c.latency_ms}
                                        </TableCell>
                                        <TableCell>
                                            {c.department_id
                                                ? (names.get(c.department_id) ??
                                                  '—')
                                                : '—'}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Section>
            </div>
            <div className="min-w-0 space-y-6">
                <Section title={t('departments.classifier.test')}>
                    <Textarea
                        value={sample}
                        maxLength={1000}
                        rows={2}
                        placeholder={t('departments.classifier.sample')}
                        onChange={(e) => setSample(e.target.value)}
                    />
                    <Button
                        disabled={busy || !sample.trim() || !server.url}
                        onClick={test}
                    >
                        {t('departments.classifier.run')}
                    </Button>
                    {result && (
                        <div
                            className="space-y-1 text-sm"
                            data-testid="classifier-test-result"
                        >
                            <p>
                                {t('departments.classifier.outcome', {
                                    outcome: result.outcome,
                                    ms: result.latency_ms,
                                })}
                            </p>
                            {result.answer && (
                                <p>
                                    {t('departments.classifier.answer')}:{' '}
                                    <code>{JSON.stringify(result.answer)}</code>
                                </p>
                            )}
                            {result.department && (
                                <p>
                                    → {result.department.name} (@
                                    {result.department.code})
                                </p>
                            )}
                        </div>
                    )}
                </Section>
                <Section
                    title={t('departments.classifier.codes')}
                    description={t('departments.classifier.codesHint')}
                >
                    <ul className="-my-2 divide-y text-sm">
                        {departments.map((d) => (
                            <li
                                key={d.id}
                                className="flex items-center justify-between gap-3 py-2"
                            >
                                <span className="truncate">{d.name}</span>
                                <CopyCode code={d.code} />
                            </li>
                        ))}
                    </ul>
                </Section>
                <Section
                    title={t('departments.classifier.secret')}
                    description={t('departments.classifier.secretHint')}
                >
                    {secret ? (
                        <Alert>
                            <AlertDescription className="space-y-2">
                                <p>{t('departments.classifier.rotated')}</p>
                                <div className="flex items-center gap-2">
                                    <code className="rounded bg-muted px-2 py-1 text-xs break-all">
                                        {secret}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            void navigator.clipboard.writeText(
                                                secret,
                                            );
                                            notify({
                                                ok: true,
                                                data: undefined,
                                                message: t(
                                                    'departments.classifier.copied',
                                                ),
                                            });
                                        }}
                                    >
                                        <Copy />{' '}
                                        {t('departments.classifier.copy')}
                                    </Button>
                                </div>
                            </AlertDescription>
                        </Alert>
                    ) : (
                        server.secret_preview && (
                            <code className="text-sm text-muted-foreground">
                                ••••••••{server.secret_preview}
                            </code>
                        )
                    )}
                    <Button variant="outline" disabled={busy} onClick={rotate}>
                        <RefreshCw /> {t('departments.classifier.rotate')}
                    </Button>
                </Section>
            </div>
        </div>
    );
}
