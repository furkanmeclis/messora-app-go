'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, DatabaseZap, X } from 'lucide-react';
import {
    DataRequestDeclarations,
    DataRequestStatusBadge,
    DataRequestTimeline,
} from '@/components/data-requests';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Empty,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { NumberField } from '@/components/ui/number-field';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { DATA_REQUEST_KINDS, DATA_REQUEST_STATUSES } from '@/lib/data-requests';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
    approveDataRequestAction,
    rejectDataRequestAction,
    saveDataRequestSettingsAction,
} from '../../data-request-actions';

type DataRequest = Schemas['DataRequest'];
type Settings = Schemas['DataRequestSettings'];

function href(status: string, kind: string) {
    const q = new URLSearchParams();
    if (status !== 'all') q.set('status', status);
    if (kind !== 'all') q.set('kind', kind);
    const s = q.toString();
    return s ? `/data-requests?${s}` : '/data-requests';
}

function Chip({
    to,
    active,
    children,
}: {
    to: string;
    active: boolean;
    children: React.ReactNode;
}) {
    return (
        <Link
            href={to}
            className={cn(
                'rounded-full border px-3 py-1 text-sm',
                active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
            )}
        >
            {children}
        </Link>
    );
}

export function DataRequestsAdmin({
    requests,
    settings,
    status,
    kind,
}: {
    requests: DataRequest[];
    settings: Settings;
    status: string;
    kind: string;
}) {
    const t = useT();
    return (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid content-start gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    {(['all', ...DATA_REQUEST_STATUSES] as string[]).map(
                        (s) => (
                            <Chip
                                key={s}
                                to={href(s, kind)}
                                active={status === s}
                            >
                                {s === 'all'
                                    ? t('privacy.admin.all')
                                    : t(`privacy.statuses.${s}` as MessageKey)}
                            </Chip>
                        ),
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(['all', ...DATA_REQUEST_KINDS] as string[]).map((k) => (
                        <Chip key={k} to={href(status, k)} active={kind === k}>
                            {k === 'all'
                                ? t('privacy.admin.allKinds')
                                : t(`privacy.kinds.${k}` as MessageKey)}
                        </Chip>
                    ))}
                </div>
                {requests.length === 0 ? (
                    <Empty className="rounded-lg border py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <DatabaseZap />
                            </EmptyMedia>
                            <EmptyTitle>{t('privacy.admin.empty')}</EmptyTitle>
                        </EmptyHeader>
                    </Empty>
                ) : (
                    <ul className="grid gap-2">
                        {requests.map((r) => (
                            <li key={r.id}>
                                <Row request={r} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <SettingsCard settings={settings} />
        </div>
    );
}

function Row({ request: r }: { request: DataRequest }) {
    const t = useT();
    const fmt = useFormatDateTime();
    const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);
    return (
        <details
            className="rounded-lg border bg-card"
            data-testid="admin-data-request"
            data-id={r.id}
            data-tenant={r.tenant?.slug}
        >
            <summary className="grid cursor-pointer list-none grid-cols-2 gap-x-4 gap-y-1 p-3 text-sm sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,1fr)]">
                <span className="min-w-0 truncate font-medium">
                    {r.tenant?.name ?? '—'}
                    {r.tenant && (
                        <span className="ml-1 font-mono text-xs text-muted-foreground">
                            {r.tenant.slug}
                        </span>
                    )}
                </span>
                <span>{t(`privacy.kinds.${r.kind}` as MessageKey)}</span>
                <span>
                    <DataRequestStatusBadge status={r.status} />
                </span>
                <span className="text-muted-foreground">
                    <span className="sr-only">
                        {t('privacy.admin.columns.requested')}:{' '}
                    </span>
                    {fmt(r.created_at)}
                </span>
                <span
                    className={cn(
                        r.overdue
                            ? 'font-medium text-destructive'
                            : 'text-muted-foreground',
                    )}
                >
                    {t('privacy.admin.columns.due')}: {fmt(r.due_at)}
                    {r.overdue && ` · ${t('privacy.list.overdue')}`}
                </span>
            </summary>
            <div className="grid gap-4 border-t p-4 text-sm">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                    <Item label={t('privacy.admin.detail.requester')}>
                        {r.requested_by
                            ? `${r.requested_by.name} <${r.requested_by.email}>`
                            : '—'}
                    </Item>
                    <Item label={t('privacy.admin.detail.ip')}>
                        <span className="font-mono">
                            {r.declared_ip ?? '—'}
                        </span>
                    </Item>
                    <Item label={t('privacy.admin.detail.declaredAt')}>
                        {fmt(r.declared_at)}
                    </Item>
                    <Item label={t('privacy.admin.detail.version')}>
                        <span className="font-mono">
                            {r.declaration_version}
                        </span>
                    </Item>
                    {r.run_after && (
                        <Item label={t('privacy.admin.columns.coolingOff')}>
                            {fmt(r.run_after)}
                        </Item>
                    )}
                    {r.expires_at && (
                        <Item label={t('privacy.list.expires')}>
                            {fmt(r.expires_at)}
                        </Item>
                    )}
                    {r.auto_approved && (
                        <Item label={t('privacy.admin.detail.autoApproved')}>
                            ✓
                        </Item>
                    )}
                    {r.kind === 'export' && (
                        <Item label={t('privacy.list.downloads')}>
                            {r.download_count}
                        </Item>
                    )}
                </dl>
                {r.note && (
                    <p>
                        <span className="text-muted-foreground">
                            {t('privacy.list.note')}:{' '}
                        </span>
                        {r.note}
                    </p>
                )}
                {r.decision_reason && (
                    <p>
                        <span className="text-muted-foreground">
                            {t('privacy.list.reason')}:{' '}
                        </span>
                        {r.decision_reason}
                    </p>
                )}
                {r.error && (
                    <p className="text-destructive">
                        {t('privacy.list.error')}: {r.error}
                    </p>
                )}
                <DataRequestDeclarations request={r} />
                <DataRequestTimeline request={r} />
                {r.status === 'pending_approval' && (
                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="sm"
                            onClick={() => setDialog('approve')}
                            data-testid="admin-data-request-approve"
                        >
                            <Check /> {t('privacy.admin.approve.button')}
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDialog('reject')}
                            data-testid="admin-data-request-reject"
                        >
                            <X /> {t('privacy.admin.reject.button')}
                        </Button>
                    </div>
                )}
            </div>
            {dialog && (
                <DecisionDialog
                    id={r.id}
                    mode={dialog}
                    onClose={() => setDialog(null)}
                />
            )}
        </details>
    );
}

function Item({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words">{children}</dd>
        </div>
    );
}

function DecisionDialog({
    id,
    mode,
    onClose,
}: {
    id: string;
    mode: 'approve' | 'reject';
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [text, setText] = useState('');
    const [pending, start] = useTransition();
    const valid = mode === 'approve' || text.trim().length >= 3;
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        start(async () => {
            const r =
                mode === 'approve'
                    ? await approveDataRequestAction(id, text)
                    : await rejectDataRequestAction(id, text);
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    };
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <form onSubmit={submit} className="grid gap-4">
                    <DialogHeader>
                        <DialogTitle>
                            {t(`privacy.admin.${mode}.title` as MessageKey)}
                        </DialogTitle>
                        <DialogDescription>
                            {t(
                                `privacy.admin.${mode}.description` as MessageKey,
                            )}
                        </DialogDescription>
                    </DialogHeader>
                    <Field>
                        <FieldLabel htmlFor="dr-decision">
                            {mode === 'approve'
                                ? t('privacy.admin.approve.note')
                                : t('privacy.admin.reject.reason')}
                        </FieldLabel>
                        <Textarea
                            id="dr-decision"
                            rows={3}
                            maxLength={2000}
                            required={mode === 'reject'}
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                    </Field>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={!valid || pending}
                            variant={
                                mode === 'reject' ? 'destructive' : 'default'
                            }
                            data-testid="admin-data-request-confirm"
                        >
                            {pending && <Spinner />}
                            {t(`privacy.admin.${mode}.button` as MessageKey)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function SettingsCard({ settings }: { settings: Settings }) {
    const t = useT();
    const router = useRouter();
    const [v, setV] = useState(settings);
    const [pending, start] = useTransition();
    const inRange = (n: number, lo: number, hi: number) =>
        Number.isInteger(n) && n >= lo && n <= hi;
    const valid =
        inRange(v.cooling_off_days, 1, 90) &&
        inRange(v.export_link_days, 1, 30);
    const save = (e: React.FormEvent) => {
        e.preventDefault();
        start(async () => {
            if (notify(await saveDataRequestSettingsAction(v)))
                router.refresh();
        });
    };
    return (
        <section
            aria-labelledby="dr-settings"
            className="grid content-start gap-4 rounded-lg border bg-card p-4"
        >
            <div>
                <h2 id="dr-settings" className="font-medium">
                    {t('privacy.admin.settings.title')}
                </h2>
                <p className="text-sm text-muted-foreground">
                    {t('privacy.admin.settings.description')}
                </p>
            </div>
            <form onSubmit={save} className="grid gap-4">
                <Field orientation="horizontal">
                    <Switch
                        id="dr-auto"
                        checked={v.auto_approve_exports}
                        onCheckedChange={(c) =>
                            setV({ ...v, auto_approve_exports: c })
                        }
                    />
                    <div className="grid gap-1">
                        <FieldLabel htmlFor="dr-auto">
                            {t('privacy.admin.settings.autoApprove')}
                        </FieldLabel>
                        <FieldDescription>
                            {t('privacy.admin.settings.autoApproveHint')}
                        </FieldDescription>
                    </div>
                </Field>
                <Field>
                    <FieldLabel htmlFor="dr-cooling">
                        {t('privacy.admin.settings.coolingOff')}
                    </FieldLabel>
                    <NumberField
                        id="dr-cooling"
                        min={1}
                        max={90}
                        value={v.cooling_off_days}
                        onValueChange={(n) =>
                            setV({ ...v, cooling_off_days: n ?? 1 })
                        }
                    />
                    <FieldDescription>
                        {t('privacy.admin.settings.coolingOffHint')}
                    </FieldDescription>
                </Field>
                <Field>
                    <FieldLabel htmlFor="dr-link">
                        {t('privacy.admin.settings.linkDays')}
                    </FieldLabel>
                    <NumberField
                        id="dr-link"
                        min={1}
                        max={30}
                        value={v.export_link_days}
                        onValueChange={(n) =>
                            setV({ ...v, export_link_days: n ?? 1 })
                        }
                    />
                    <FieldDescription>
                        {t('privacy.admin.settings.linkDaysHint')}
                    </FieldDescription>
                </Field>
                <Button type="submit" disabled={!valid || pending}>
                    {pending && <Spinner />}
                    {t('privacy.admin.settings.save')}
                </Button>
            </form>
        </section>
    );
}
