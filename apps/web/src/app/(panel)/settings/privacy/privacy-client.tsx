'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
    AlertCircle,
    Copy,
    DatabaseZap,
    Download,
    KeyRound,
    Plus,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import {
    DataRequestDeclarations,
    DataRequestStatusBadge,
    DataRequestTimeline,
} from '@/components/data-requests';
import { useFormatDateTime } from '@/components/display-preferences';
import { HelpLink } from '@/components/help-link';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import {
    allAccepted,
    DATA_REQUEST_KINDS,
    declarationText,
    requestableKinds,
    type DataRequestKind,
} from '@/lib/data-requests';
import { formatBytes } from '@/lib/support';
import type { ActionResult, Schemas } from '@/lib/types';
import {
    cancelDataRequestAction,
    createDataRequestAction,
    revealDataRequestPasswordAction,
} from './actions';

type Options = Schemas['DataRequestOptions'];
type DataRequest = Schemas['DataRequest'];

/** The message of a failed action; a wrong password is named as such. */
function failure(
    t: ReturnType<typeof useT>,
    r: ActionResult<unknown>,
): string | null {
    if (r.ok) return null;
    if (r.code === 'INVALID_CREDENTIALS') return t('privacy.new.wrongPassword');
    return r.message;
}

export function DataRequestsPanel({
    options,
    requests,
}: {
    options: Options;
    requests: DataRequest[];
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const kinds = requestableKinds(requests);
    return (
        <div className="grid gap-6">
            <section
                aria-labelledby="privacy-intro"
                className="grid gap-2 rounded-lg border bg-card p-4 text-sm"
            >
                <h2 id="privacy-intro" className="font-medium">
                    {t('privacy.intro.title')}
                </h2>
                <ul className="grid list-disc gap-1.5 pl-5 text-muted-foreground">
                    <li>
                        {t('privacy.intro.export', {
                            days: options.export_link_days,
                        })}{' '}
                        {options.auto_approve_exports
                            ? t('privacy.intro.exportAuto')
                            : t('privacy.intro.exportApproval')}
                    </li>
                    <li>
                        {t('privacy.intro.erase', {
                            days: options.cooling_off_days,
                        })}
                    </li>
                    <li>{t('privacy.intro.invoices')}</li>
                    <li>
                        {t('privacy.intro.backups', {
                            days: options.backup_retention_days,
                        })}
                    </li>
                    <li>
                        {t('privacy.intro.deadline', {
                            days: options.legal_deadline_days,
                        })}
                    </li>
                </ul>
                <HelpLink article="company-data-requests" />
            </section>

            <section aria-labelledby="privacy-requests" className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="privacy-requests" className="text-base font-medium">
                        {t('privacy.list.title')}
                    </h2>
                    <Button
                        onClick={() => setOpen(true)}
                        disabled={kinds.length === 0}
                        data-testid="data-request-new"
                    >
                        <Plus /> {t('privacy.new.button')}
                    </Button>
                </div>
                {requests.length === 0 ? (
                    <Empty className="rounded-lg border py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <DatabaseZap />
                            </EmptyMedia>
                            <EmptyTitle>{t('privacy.list.empty')}</EmptyTitle>
                            <EmptyDescription>
                                {t('privacy.list.emptyHint')}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : (
                    <ul className="grid gap-3">
                        {requests.map((r) => (
                            <li key={r.id}>
                                <RequestCard request={r} />
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {open && (
                <NewRequestDialog
                    options={options}
                    kinds={kinds}
                    onClose={() => setOpen(false)}
                />
            )}
        </div>
    );
}

function NewRequestDialog({
    options,
    kinds,
    onClose,
}: {
    options: Options;
    kinds: DataRequestKind[];
    onClose: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const [kind, setKind] = useState<DataRequestKind>(kinds[0] ?? 'export');
    const [accepted, setAccepted] = useState<Set<string>>(new Set());
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [note, setNote] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, start] = useTransition();
    const declarations = options.declarations[kind];
    const ready =
        allAccepted(declarations, accepted) &&
        password !== '' &&
        (!options.requires_code || code.trim() !== '');

    const toggle = (key: string, on: boolean) =>
        setAccepted((s) => {
            const n = new Set(s);
            if (on) n.add(key);
            else n.delete(key);
            return n;
        });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!allAccepted(declarations, accepted)) {
            setError(t('privacy.new.allRequired'));
            return;
        }
        setError(null);
        start(async () => {
            const r = await createDataRequestAction({
                kind,
                password,
                ...(options.requires_code ? { code: code.trim() } : {}),
                declarations: declarations.map((d) => d.key),
                declaration_version: options.version,
                ...(note.trim() ? { note: note.trim() } : {}),
            });
            if (r.ok) {
                notify(r);
                onClose();
                router.refresh();
                return;
            }
            setPassword('');
            setCode('');
            setError(failure(t, r));
        });
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{t('privacy.new.title')}</DialogTitle>
                    <DialogDescription>
                        {t('privacy.new.description')}
                    </DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={submit}
                    className="grid gap-4"
                    data-testid="data-request-form"
                >
                    <FieldGroup>
                        <Field>
                            <FieldLabel>{t('privacy.new.kind')}</FieldLabel>
                            <RadioCards
                                value={kind}
                                onValueChange={(v) => {
                                    setKind(v as DataRequestKind);
                                    setAccepted(new Set());
                                }}
                            >
                                {DATA_REQUEST_KINDS.map((k) => (
                                    <RadioCard
                                        key={k}
                                        value={k}
                                        disabled={!kinds.includes(k)}
                                        data-testid={`data-request-kind-${k}`}
                                    >
                                        <span className="block font-medium">
                                            {t(
                                                `privacy.kinds.${k}` as MessageKey,
                                            )}
                                        </span>
                                        <span className="block text-muted-foreground">
                                            {t(
                                                `privacy.kindHints.${k}` as MessageKey,
                                            )}
                                        </span>
                                    </RadioCard>
                                ))}
                            </RadioCards>
                        </Field>
                        <Field>
                            <FieldLabel>
                                {t('privacy.new.declarations')}
                            </FieldLabel>
                            <FieldDescription>
                                {t('privacy.new.declarationsHint')}
                            </FieldDescription>
                            <div className="grid gap-2">
                                {declarations.map((d) => (
                                    <label
                                        key={d.key}
                                        className="flex items-start gap-2 rounded-md border p-2 text-sm"
                                    >
                                        <Checkbox
                                            className="mt-0.5"
                                            checked={accepted.has(d.key)}
                                            onCheckedChange={(c) =>
                                                toggle(d.key, c === true)
                                            }
                                            data-testid={`data-request-declaration-${d.key}`}
                                        />
                                        <span>
                                            {declarationText(d, locale)}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="dr-password">
                                {t('privacy.new.password')}
                            </FieldLabel>
                            <Input
                                id="dr-password"
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </Field>
                        {options.requires_code && (
                            <Field>
                                <FieldLabel htmlFor="dr-code">
                                    {t('privacy.new.code')}
                                </FieldLabel>
                                <Input
                                    id="dr-code"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    maxLength={20}
                                    value={code}
                                    onChange={(e) => setCode(e.target.value)}
                                    required
                                />
                                <FieldDescription>
                                    {t('privacy.new.codeHint')}
                                </FieldDescription>
                            </Field>
                        )}
                        <Field>
                            <FieldLabel htmlFor="dr-note">
                                {t('privacy.new.note')}
                            </FieldLabel>
                            <Textarea
                                id="dr-note"
                                maxLength={2000}
                                rows={2}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                            />
                        </Field>
                    </FieldGroup>
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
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
                            disabled={!ready || pending}
                            variant={
                                kind === 'export' ? 'default' : 'destructive'
                            }
                            data-testid="data-request-submit"
                        >
                            {pending && <Spinner />}
                            {t('privacy.new.submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function RequestCard({ request: r }: { request: DataRequest }) {
    const t = useT();
    const locale = useLocale();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const ask = useConfirm();
    const [pending, start] = useTransition();
    const [showPassword, setShowPassword] = useState(false);

    const cancel = async () => {
        const ok = await ask({
            title: t('privacy.cancel.title'),
            description: t('privacy.cancel.description'),
            confirmLabel: t('privacy.cancel.button'),
        });
        if (!ok) return;
        start(async () => {
            if (notify(await cancelDataRequestAction(r.id))) router.refresh();
        });
    };

    const dates: [string, string | null | undefined, boolean?][] = [
        [t('privacy.list.requested'), r.created_at],
        [t('privacy.list.due'), r.due_at, r.overdue === true],
        [t('privacy.list.coolingOffEnds'), r.run_after],
        [t('privacy.list.expires'), r.expires_at],
        [t('privacy.list.completed'), r.completed_at],
    ];

    return (
        <article
            className="grid gap-3 rounded-lg border bg-card p-4"
            data-testid="data-request"
            data-kind={r.kind}
            data-id={r.id}
        >
            <header className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">
                    {t(`privacy.kinds.${r.kind}` as MessageKey)}
                </h3>
                <DataRequestStatusBadge status={r.status} />
            </header>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                {dates
                    .filter(([, v]) => v)
                    .map(([label, v, late]) => (
                        <div key={label}>
                            <dt className="text-xs text-muted-foreground">
                                {label}
                            </dt>
                            <dd className={late ? 'text-destructive' : ''}>
                                {fmt(v)}
                                {late && ` · ${t('privacy.list.overdue')}`}
                            </dd>
                        </div>
                    ))}
                {r.kind === 'export' && r.file_size != null && (
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            {t('privacy.list.size')}
                        </dt>
                        <dd>{formatBytes(r.file_size, locale)}</dd>
                    </div>
                )}
                {r.kind === 'export' && r.download_count > 0 && (
                    <div>
                        <dt className="text-xs text-muted-foreground">
                            {t('privacy.list.downloads')}
                        </dt>
                        <dd>{r.download_count}</dd>
                    </div>
                )}
            </dl>
            {r.note && (
                <p className="text-sm">
                    <span className="text-muted-foreground">
                        {t('privacy.list.note')}:{' '}
                    </span>
                    {r.note}
                </p>
            )}
            {r.decision_reason && (
                <p className="text-sm">
                    <span className="text-muted-foreground">
                        {t('privacy.list.reason')}:{' '}
                    </span>
                    {r.decision_reason}
                </p>
            )}
            {r.error && (
                <p className="text-sm text-destructive">
                    {t('privacy.list.error')}: {r.error}
                </p>
            )}
            {(r.password_available || r.status === 'ready' || r.can_cancel) && (
                <div className="flex flex-wrap gap-2">
                    {r.password_available && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setShowPassword(true)}
                            data-testid="data-request-show-password"
                        >
                            <KeyRound /> {t('privacy.password.button')}
                        </Button>
                    )}
                    {r.status === 'ready' && (
                        <Button size="sm" asChild>
                            <a
                                href={`/bff/data-requests/${r.id}`}
                                download
                                data-testid="data-request-download"
                            >
                                <Download /> {t('privacy.download')}
                            </a>
                        </Button>
                    )}
                    {r.can_cancel && (
                        <Button
                            size="sm"
                            variant="ghost"
                            disabled={pending}
                            onClick={() => void cancel()}
                            data-testid="data-request-cancel"
                        >
                            {pending ? <Spinner /> : <X />}
                            {t('privacy.cancel.button')}
                        </Button>
                    )}
                </div>
            )}
            <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground select-none">
                    {t('privacy.list.timeline')}
                </summary>
                <div className="mt-3 grid gap-3">
                    <DataRequestTimeline request={r} />
                    <DataRequestDeclarations request={r} />
                </div>
            </details>
            {showPassword && (
                <PasswordDialog
                    id={r.id}
                    onClose={() => setShowPassword(false)}
                />
            )}
        </article>
    );
}

/** Asks for the account password and shows the ZIP password (never kept). */
function PasswordDialog({ id, onClose }: { id: string; onClose: () => void }) {
    const t = useT();
    const router = useRouter();
    const [password, setPassword] = useState('');
    const [value, setValue] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, start] = useTransition();

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        start(async () => {
            const r = await revealDataRequestPasswordAction(id, password);
            setPassword('');
            if (r.ok) {
                setError(null);
                setValue(r.data);
                router.refresh();
            } else {
                setError(failure(t, r));
            }
        });
    };
    const copy = async () => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            toast.success(t('privacy.password.copied'));
        } catch {
            // Clipboard access can be refused; the value stays selectable.
        }
    };
    const close = () => {
        setValue(null);
        onClose();
    };

    return (
        <Dialog open onOpenChange={(o) => !o && close()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{t('privacy.password.title')}</DialogTitle>
                    <DialogDescription>
                        {t('privacy.password.description')}
                    </DialogDescription>
                </DialogHeader>
                {value ? (
                    <div className="grid gap-3">
                        <p className="text-xs font-medium text-muted-foreground">
                            {t('privacy.password.value')}
                        </p>
                        <div className="flex items-center gap-2">
                            <code
                                className="flex-1 rounded bg-muted px-2 py-1.5 font-mono text-sm break-all select-all"
                                data-testid="data-request-password"
                            >
                                {value}
                            </code>
                            <Button size="sm" variant="outline" onClick={copy}>
                                <Copy /> {t('privacy.password.copy')}
                            </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {t('privacy.password.warning')}
                        </p>
                        <DialogFooter>
                            <Button onClick={close}>{t('common.close')}</Button>
                        </DialogFooter>
                    </div>
                ) : (
                    <form onSubmit={submit} className="grid gap-3">
                        <Field>
                            <FieldLabel htmlFor="dr-reveal-password">
                                {t('privacy.password.accountPassword')}
                            </FieldLabel>
                            <Input
                                id="dr-reveal-password"
                                type="password"
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoFocus
                            />
                        </Field>
                        {error && (
                            <Alert variant="destructive">
                                <AlertCircle />
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={close}
                            >
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                disabled={!password || pending}
                                data-testid="data-request-reveal"
                            >
                                {pending && <Spinner />}
                                {t('privacy.password.show')}
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
