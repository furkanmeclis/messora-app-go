'use client';

import { storedError } from '@/i18n/stored-errors';
import { fold } from '@/i18n/text';
import { formatBytes } from '@/lib/plan';
import { planErrorText } from '@/components/plan-hint';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import {
    AlertCircle,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Upload,
} from 'lucide-react';
import { notify } from '@/components/notify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Field,
    FieldDescription,
    FieldLabel,
    FieldLegend,
    FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { useFormatDateTime } from '@/components/display-preferences';
import { FileDrop } from '@/components/ui/file-drop';
import { RadioCard, RadioCards } from '@/components/ui/radio-cards';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import type { MessageKey, Translate } from '@/i18n/translate';
import {
    failedRows,
    guessTarget,
    IMPORT_TARGETS,
    type FailedRow,
    type ImportTarget,
} from '@/lib/contact-import';
import type { ContactImport } from '@/lib/types';
import {
    cancelImportAction,
    getImportAction,
    startImportAction,
} from '../actions';
import { TagsInput } from '../tags-input';
import { ClientDataTable } from '@/components/client-data-table';
import { TableEmpty } from '@/components/table-empty';

const MAX_BYTES = 50 * 1024 * 1024;

const STATUS: Record<
    ContactImport['status'],
    'secondary' | 'outline' | 'destructive'
> = {
    uploaded: 'outline',
    queued: 'outline',
    running: 'secondary',
    completed: 'secondary',
    failed: 'destructive',
    cancelled: 'outline',
};

export function ImportStatus({ status }: { status: ContactImport['status'] }) {
    const t = useT();
    return (
        <Badge variant={STATUS[status]} data-testid="import-status">
            {t(`contacts.imports.status.${status}`)}
        </Badge>
    );
}

function ProgressBar({
    value,
    max,
    label,
}: {
    value: number;
    max: number;
    label: string;
}) {
    const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
        >
            <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${pct}%` }}
            />
        </div>
    );
}

// ── Upload ─────────────────────────────────────────────────────────────────

type UploadError = { message: string; signedOut?: boolean };

/** Sends the file with XMLHttpRequest, which reports upload progress. */
function upload(
    t: Translate,
    file: File,
    onProgress: (loaded: number) => void,
): { done: Promise<ContactImport>; abort: () => void } {
    const xhr = new XMLHttpRequest();
    const done = new Promise<ContactImport>((resolve, reject) => {
        xhr.open(
            'POST',
            `/bff/contact-imports?filename=${encodeURIComponent(file.name)}`,
        );
        const lower = file.name.toLowerCase();
        xhr.setRequestHeader(
            'Content-Type',
            lower.endsWith('.xlsx')
                ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                : 'text/csv',
        );
        xhr.upload.onprogress = (e) => onProgress(e.loaded);
        xhr.onerror = () =>
            reject({ message: t('contacts.imports.uploadNetwork') });
        xhr.onabort = () =>
            reject({ message: t('contacts.imports.uploadCancelled') });
        xhr.onload = () => {
            let body: {
                data?: ContactImport;
                error?: {
                    code?: string;
                    message?: string;
                    details?: {
                        field?: string;
                        code?: string;
                        message?: string;
                    }[];
                };
            } | null = null;
            try {
                body = JSON.parse(xhr.responseText);
            } catch {
                body = null;
            }
            if (xhr.status === 401) {
                reject({
                    message: t('errors.SESSION_INVALID'),
                    signedOut: true,
                });
                return;
            }
            if (xhr.status === 201 && body?.data) {
                resolve(body.data);
                return;
            }
            reject({
                message:
                    planErrorText(t, body?.error) ??
                    body?.error?.details?.[0]?.message ??
                    body?.error?.message ??
                    t('contacts.imports.uploadFailed', { status: xhr.status }),
            });
        };
        xhr.send(file);
    });
    return { done, abort: () => xhr.abort() };
}

export function UploadCard() {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const inputId = useId();
    const abort = useRef<(() => void) | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [loaded, setLoaded] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => () => abort.current?.(), []);

    const choose = (f: File | undefined) => {
        setError('');
        setLoaded(0);
        if (!f) return setFile(null);
        if (!/\.(csv|txt|xlsx)$/i.test(f.name)) {
            setFile(null);
            setError(t('contacts.imports.wrongType'));
            return;
        }
        if (f.size > MAX_BYTES) {
            setFile(null);
            setError(t('contacts.imports.tooLarge'));
            return;
        }
        if (f.size === 0) {
            setFile(null);
            setError(t('contacts.imports.empty'));
            return;
        }
        setFile(f);
    };

    const start = async () => {
        if (!file) return;
        setBusy(true);
        setError('');
        const u = upload(t, file, setLoaded);
        abort.current = u.abort;
        try {
            const imp = await u.done;
            router.push(`/contacts/import/${imp.id}`);
        } catch (e) {
            const err = e as UploadError;
            if (err.signedOut) {
                router.push('/login?next=/contacts/import');
                return;
            }
            setError(err.message);
            setBusy(false);
        } finally {
            abort.current = null;
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('contacts.imports.step1')}</CardTitle>
                <CardDescription>
                    {t('contacts.imports.step1Hint')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <FileDrop
                    accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    file={file}
                    disabled={busy}
                    onFile={(f) => choose(f ?? undefined)}
                    hint={t('contacts.imports.formats')}
                />
                {file && (
                    <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2">
                            <FileSpreadsheet className="size-4 text-muted-foreground" />
                            <span className="font-medium">{file.name}</span>
                            <span className="text-muted-foreground">
                                {formatBytes(file.size, locale)}
                            </span>
                        </div>
                        {busy && (
                            <>
                                <ProgressBar
                                    value={loaded}
                                    max={file.size}
                                    label={t('contacts.imports.uploadProgress')}
                                />
                                <p
                                    className="text-xs text-muted-foreground"
                                    aria-live="polite"
                                >
                                    {loaded < file.size
                                        ? t('contacts.imports.uploading', {
                                              loaded: formatBytes(
                                                  loaded,
                                                  locale,
                                              ),
                                              total: formatBytes(
                                                  file.size,
                                                  locale,
                                              ),
                                          })
                                        : t('contacts.imports.reading')}
                                </p>
                            </>
                        )}
                    </div>
                )}
                {error && (
                    <Alert variant="destructive" id={`${inputId}-error`}>
                        <AlertCircle />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
            </CardContent>
            <CardFooter className="justify-end gap-2">
                {busy && (
                    <Button variant="outline" onClick={() => abort.current?.()}>
                        {t('contacts.imports.cancelUpload')}
                    </Button>
                )}
                <Button disabled={!file || busy} onClick={start}>
                    {busy ? <Spinner /> : <Upload />}{' '}
                    {t('contacts.imports.upload')}
                </Button>
            </CardFooter>
        </Card>
    );
}

// ── Recent imports ─────────────────────────────────────────────────────────

export function ImportList({ imports }: { imports: ContactImport[] }) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    return (
        <ClientDataTable
            rows={imports}
            rowId={(i) => i.id}
            storageKey="contact-imports"
            initialSort="-uploaded"
            pageSize={10}
            searchText={(i) => i.filename}
            searchPlaceholder={t('table.search')}
            empty={
                <TableEmpty
                    icon={FileSpreadsheet}
                    title={t('contacts.imports.none')}
                    hint={t('contacts.imports.noneHint')}
                ></TableEmpty>
            }
            columns={[
                {
                    id: 'file',
                    header: t('contacts.imports.file'),
                    hideable: false,
                    sortValue: (i) => i.filename,
                    cell: (i) => (
                        <Link
                            href={`/contacts/import/${i.id}`}
                            className="font-medium hover:underline"
                        >
                            {i.filename}
                        </Link>
                    ),
                },
                {
                    id: 'status',
                    header: t('contacts.imports.statusLabel'),
                    sortValue: (i) => t(`contacts.imports.status.${i.status}`),
                    cell: (i) => <ImportStatus status={i.status} />,
                },
                {
                    id: 'rows',
                    header: t('contacts.imports.rows'),
                    className: 'text-right',
                    sortValue: (i) => i.total_rows,
                    cell: (i) => (
                        <span className="tabular-nums">
                            {number(i.total_rows)}
                        </span>
                    ),
                },
                {
                    id: 'created',
                    header: t('contacts.imports.createdUpdated'),
                    className: 'text-right',
                    sortValue: (i) => i.created_count + i.updated_count,
                    cell: (i) => (
                        <span className="tabular-nums">
                            {number(i.created_count)} /{' '}
                            {number(i.updated_count)}
                        </span>
                    ),
                },
                {
                    id: 'failed',
                    header: t('contacts.imports.counters.failed'),
                    className: 'text-right',
                    sortValue: (i) => i.failed_count,
                    cell: (i) => (
                        <span className="tabular-nums">
                            {number(i.failed_count)}
                        </span>
                    ),
                },
                {
                    id: 'uploaded',
                    header: t('contacts.imports.uploaded'),
                    sortValue: (i) => i.created_at,
                    cell: (i) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {formatDateTime(i.created_at)}
                        </span>
                    ),
                },
            ]}
            rowMenu={(i) => [
                [
                    {
                        id: 'open',
                        label: i.filename,
                        icon: FileSpreadsheet,
                        run: () => router.push(`/contacts/import/${i.id}`),
                    },
                ],
            ]}
            onRowClick={(i) => router.push(`/contacts/import/${i.id}`)}
        />
    );
}

// ── Wizard ─────────────────────────────────────────────────────────────────

type Option = { id: string; name: string };
type TagOption = { name: string; color: string };

export function ImportWizard({
    initial,
    groups,
    tags,
}: {
    initial: ContactImport;
    groups: Option[];
    tags: TagOption[];
}) {
    const [imp, setImp] = useState(initial);
    if (imp.status === 'uploaded') {
        return (
            <MappingStep
                imp={imp}
                groups={groups}
                tags={tags}
                onStarted={setImp}
            />
        );
    }
    return <ProgressView imp={imp} onChange={setImp} />;
}

// ── Step 2: mapping ────────────────────────────────────────────────────────

const targetLabel = (t: Translate, target: ImportTarget) =>
    t(`contacts.imports.targets.${target}` as MessageKey);

function attrName(header: string): string {
    return fold(header.trim())
        .replace(/^attr:/, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60);
}

type ColumnChoice = { target: ImportTarget; attr: string };

function MappingStep({
    imp,
    groups,
    tags,
    onStarted,
}: {
    imp: ContactImport;
    groups: Option[];
    tags: TagOption[];
    onStarted: (i: ContactImport) => void;
}) {
    const t = useT();
    const { number } = useNumbers();
    const [choices, setChoices] = useState<ColumnChoice[]>(() => {
        const used = new Set<ImportTarget>();
        return imp.headers.map((h) => {
            if (h.toLowerCase().startsWith('attr:')) {
                return { target: 'attr' as ImportTarget, attr: attrName(h) };
            }
            let g = guessTarget(h);
            if (g !== 'skip' && used.has(g)) g = 'skip';
            used.add(g);
            return { target: g, attr: attrName(h) };
        });
    });
    const [policy, setPolicy] = useState<'skip' | 'update'>('skip');
    const [extraTags, setExtraTags] = useState<string[]>([]);
    const [group, setGroup] = useState('');
    const [error, setError] = useState('');
    const [pending, startTransition] = useTransition();

    const sample = (col: number) =>
        imp.preview
            .map((r) => r[col] ?? '')
            .filter((v) => v !== '')
            .slice(0, 3);

    const set = (i: number, patch: Partial<ColumnChoice>) =>
        setChoices((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x)));

    const build = (): Record<string, string> | string => {
        const mapping: Record<string, string> = {};
        for (const [i, c] of choices.entries()) {
            if (c.target === 'skip') continue;
            const header = imp.headers[i]!;
            let key: string = c.target;
            if (c.target === 'attr') {
                const n = c.attr.trim();
                if (!n) return t('contacts.imports.errAttrName', { header });
                key = `attr:${n}`;
            }
            if (mapping[key]) {
                return c.target === 'attr'
                    ? t('contacts.imports.errAttrTwice', { name: c.attr })
                    : t('contacts.imports.errTwice', {
                          target: targetLabel(t, c.target),
                      });
            }
            mapping[key] = header;
        }
        if (!mapping.phone) return t('contacts.imports.errPhone');
        return mapping;
    };

    const start = () => {
        const mapping = build();
        if (typeof mapping === 'string') {
            setError(mapping);
            return;
        }
        setError('');
        startTransition(async () => {
            const r = await startImportAction(imp.id, {
                mapping,
                duplicate_policy: policy,
                add_tags: extraTags,
                group_id: group || undefined,
            });
            if (!r.ok) {
                setError(Object.values(r.fieldErrors ?? {})[0] ?? r.message);
                return;
            }
            notify(r);
            const fresh = await getImportAction(imp.id);
            onStarted(
                fresh.ok ? fresh.data : { ...imp, status: 'queued' as const },
            );
        });
    };

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>{t('contacts.imports.step2')}</CardTitle>
                    <CardDescription>
                        {t('contacts.imports.rowsFound', {
                            count: imp.total_rows,
                            formatted: number(imp.total_rows),
                        })}{' '}
                        {t('contacts.imports.step2Hint')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>
                                    {t('contacts.imports.column')}
                                </TableHead>
                                <TableHead className="max-sm:hidden">
                                    {t('contacts.imports.firstValues')}
                                </TableHead>
                                <TableHead className="sm:w-72">
                                    {t('contacts.imports.importAs')}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {imp.headers.map((h, i) => {
                                const c = choices[i]!;
                                return (
                                    <TableRow key={`${i}-${h}`}>
                                        <TableCell className="font-medium whitespace-normal">
                                            {h || (
                                                <span className="text-muted-foreground">
                                                    {t(
                                                        'contacts.imports.noName',
                                                    )}
                                                </span>
                                            )}
                                            <span className="line-clamp-2 text-xs font-normal break-all text-muted-foreground sm:hidden">
                                                {sample(i).join(' · ')}
                                            </span>
                                        </TableCell>
                                        <TableCell className="max-w-xs text-sm text-muted-foreground max-sm:hidden">
                                            <span className="line-clamp-2 break-all">
                                                {sample(i).join(' · ') || '—'}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col gap-2">
                                                <Select
                                                    value={c.target}
                                                    onValueChange={(v) =>
                                                        set(i, {
                                                            target: v as ImportTarget,
                                                        })
                                                    }
                                                >
                                                    <SelectTrigger
                                                        className="w-full"
                                                        aria-label={t(
                                                            'contacts.imports.importColumnAs',
                                                            {
                                                                column:
                                                                    h || i + 1,
                                                            },
                                                        )}
                                                    >
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {IMPORT_TARGETS.map(
                                                            (v) => (
                                                                <SelectItem
                                                                    key={v}
                                                                    value={v}
                                                                >
                                                                    {targetLabel(
                                                                        t,
                                                                        v,
                                                                    )}
                                                                </SelectItem>
                                                            ),
                                                        )}
                                                    </SelectContent>
                                                </Select>
                                                {c.target === 'attr' && (
                                                    <Input
                                                        aria-label={t(
                                                            'contacts.imports.attrNameFor',
                                                            {
                                                                column:
                                                                    h || i + 1,
                                                            },
                                                        )}
                                                        placeholder={t(
                                                            'contacts.imports.fieldName',
                                                        )}
                                                        maxLength={60}
                                                        value={c.attr}
                                                        onChange={(e) =>
                                                            set(i, {
                                                                attr: e.target
                                                                    .value,
                                                            })
                                                        }
                                                    />
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>{t('contacts.imports.step3')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-6 md:grid-cols-2">
                    <FieldSet>
                        <FieldLegend variant="label">
                            {t('contacts.imports.duplicates')}
                        </FieldLegend>
                        <RadioCards
                            name="duplicate_policy"
                            value={policy}
                            onValueChange={(v) =>
                                setPolicy(v as 'skip' | 'update')
                            }
                        >
                            {(['skip', 'update'] as const).map((v) => (
                                <RadioCard key={v} value={v}>
                                    <span className="font-medium">
                                        {t(`contacts.imports.policy.${v}`)}
                                    </span>
                                    <span className="block text-muted-foreground">
                                        {t(`contacts.imports.policy.${v}Hint`)}
                                    </span>
                                </RadioCard>
                            ))}
                        </RadioCards>
                    </FieldSet>
                    <div className="space-y-6">
                        <Field>
                            <FieldLabel htmlFor="import-tags">
                                {t('contacts.imports.tagAll')}
                            </FieldLabel>
                            <TagsInput
                                id="import-tags"
                                value={extraTags}
                                onChange={setExtraTags}
                                suggestions={tags}
                                max={10}
                            />
                            <FieldDescription>
                                {t('contacts.imports.tagAllHint')}
                            </FieldDescription>
                        </Field>
                        <Field>
                            <FieldLabel htmlFor="import-group">
                                {t('contacts.imports.groupAll')}
                            </FieldLabel>
                            <Select
                                value={group || 'none'}
                                onValueChange={(v) =>
                                    setGroup(v === 'none' ? '' : v)
                                }
                            >
                                <SelectTrigger
                                    id="import-group"
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">
                                        {t('contacts.imports.noGroup')}
                                    </SelectItem>
                                    {groups.map((g) => (
                                        <SelectItem key={g.id} value={g.id}>
                                            {g.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                    </div>
                </CardContent>
                <CardFooter className="flex-col items-stretch gap-3">
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle />
                            <AlertDescription role="alert">
                                {error}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" asChild>
                            <Link href="/contacts/import">
                                {t('common.back')}
                            </Link>
                        </Button>
                        <Button onClick={start} disabled={pending}>
                            {pending && <Spinner />}{' '}
                            {t('contacts.imports.start')}
                        </Button>
                    </div>
                </CardFooter>
            </Card>
        </div>
    );
}

// ── Step 4: progress ───────────────────────────────────────────────────────

const ACTIVE: ContactImport['status'][] = ['queued', 'running'];

function ProgressView({
    imp,
    onChange,
}: {
    imp: ContactImport;
    onChange: (i: ContactImport) => void;
}) {
    const locale = useLocale();
    const t = useT();
    const { number } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();
    const active = ACTIVE.includes(imp.status);

    // Poll while the worker runs; stop on any finished state.
    useEffect(() => {
        if (!active) return;
        let stopped = false;
        const timer = setInterval(async () => {
            const r = await getImportAction(imp.id);
            if (!stopped && r.ok) onChange(r.data);
        }, 2000);
        return () => {
            stopped = true;
            clearInterval(timer);
        };
    }, [active, imp.id, onChange]);

    const counters = [
        ['created', imp.created_count],
        ['updated', imp.updated_count],
        ['skipped', imp.skipped_count],
        ['failed', imp.failed_count],
    ] as const;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    {imp.status === 'completed' ? (
                        <CheckCircle2 className="size-5 text-primary" />
                    ) : active ? (
                        <Spinner />
                    ) : null}
                    {active
                        ? t('contacts.imports.importing')
                        : t('contacts.imports.finished')}
                    <ImportStatus status={imp.status} />
                </CardTitle>
                <CardDescription>
                    {active
                        ? t('contacts.imports.leaveHint')
                        : imp.finished_at
                          ? t('contacts.imports.finishedAt', {
                                time: formatDateTime(imp.finished_at),
                            })
                          : null}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="space-y-2">
                    <ProgressBar
                        value={imp.processed_rows}
                        max={imp.total_rows}
                        label={t('contacts.imports.progress')}
                    />
                    <p
                        className="text-sm text-muted-foreground"
                        aria-live="polite"
                        data-testid="import-processed"
                    >
                        {t('contacts.imports.processed', {
                            done: number(imp.processed_rows),
                            total: number(imp.total_rows),
                        })}
                    </p>
                </div>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {counters.map(([key, n]) => (
                        <div key={key} className="rounded-lg border p-3">
                            <dt className="text-xs text-muted-foreground">
                                {t(`contacts.imports.counters.${key}`)}
                            </dt>
                            <dd
                                className="text-2xl font-semibold tabular-nums"
                                data-testid={`import-${key}`}
                            >
                                {number(n)}
                            </dd>
                        </div>
                    ))}
                </dl>
                {imp.has_error_report && (
                    <FailedRows id={imp.id} total={imp.failed_count} />
                )}
                {imp.last_error && (
                    <Alert variant="destructive">
                        <AlertCircle />
                        <AlertTitle>{t('contacts.imports.stopped')}</AlertTitle>
                        <AlertDescription>
                            {storedError(locale, imp.last_error)}
                        </AlertDescription>
                    </Alert>
                )}
            </CardContent>
            <CardFooter className="flex-wrap justify-end gap-2">
                {imp.has_error_report && (
                    <Button variant="outline" asChild>
                        <a
                            href={`/bff/contact-imports/${imp.id}/errors`}
                            download
                        >
                            <Download /> {t('contacts.imports.downloadFailed')}
                        </a>
                    </Button>
                )}
                {active ? (
                    <Button
                        variant="destructive"
                        disabled={pending}
                        onClick={() =>
                            startTransition(async () => {
                                const r = await cancelImportAction(imp.id);
                                if (notify(r)) onChange(r.data);
                            })
                        }
                    >
                        {pending && <Spinner />} {t('contacts.imports.cancel')}
                    </Button>
                ) : (
                    <>
                        <Button variant="outline" asChild>
                            <Link href="/contacts/import">
                                {t('contacts.imports.another')}
                            </Link>
                        </Button>
                        <Button asChild>
                            <Link href="/contacts">
                                {t('contacts.imports.viewContacts')}
                            </Link>
                        </Button>
                    </>
                )}
            </CardFooter>
        </Card>
    );
}

const SHOWN_FAILURES = 5;

/** Why rows were left out: the first of them, the rest is in the file. */
function FailedRows({ id, total }: { id: string; total: number }) {
    const t = useT();
    const { number } = useNumbers();
    const [rows, setRows] = useState<FailedRow[]>([]);
    useEffect(() => {
        const stop = new AbortController();
        fetch(`/bff/contact-imports/${id}/errors`, { signal: stop.signal })
            .then((r) => (r.ok ? r.text() : ''))
            .then((csv) => setRows(failedRows(csv, SHOWN_FAILURES)))
            .catch(() => undefined);
        return () => stop.abort();
    }, [id]);
    if (rows.length === 0) return null;
    return (
        <section className="space-y-2" data-testid="import-failures">
            <h3 className="text-sm font-medium">
                {t('contacts.imports.failures.title')}
            </h3>
            <ul className="divide-y rounded-lg border text-sm">
                {rows.map((r) => (
                    <li key={r.line} className="space-y-0.5 px-3 py-2">
                        <p>
                            {t('contacts.imports.failures.row', {
                                line: r.line,
                                reason: t(
                                    `contacts.imports.failures.reasons.${r.reason}`,
                                ),
                            })}
                        </p>
                        <p className="text-xs break-words text-muted-foreground">
                            {r.row}
                        </p>
                    </li>
                ))}
            </ul>
            {total > rows.length && (
                <p className="text-xs text-muted-foreground">
                    {t('contacts.imports.failures.more', {
                        count: number(total - rows.length),
                    })}
                </p>
            )}
        </section>
    );
}
