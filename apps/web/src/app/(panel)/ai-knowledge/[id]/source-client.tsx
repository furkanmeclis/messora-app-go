'use client';

import { useCallback, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
    ExternalLink,
    Pencil,
    Plus,
    RefreshCw,
    Trash2,
    Upload,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Segmented } from '@/components/ui/segmented';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useLocale, useT } from '@/i18n/client';
import {
    contentText,
    isRunning,
    plainText,
    problemText,
} from '@/lib/knowledge';
import { formatBytes } from '@/lib/plan';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { deleteEntryAction, documentAction, documentsAction } from '../actions';
import {
    KIND_ICONS,
    StatusBadge,
    useRefreshWhile,
    useSourceActions,
    type Source,
} from '../source-ui';
import { EntryDialog, ImportDialog, SettingsDialog } from './dialogs';

type Doc = Schemas['KnowledgeDocument'];

/** The address without its host, as the list shows it. */
function path(url: string): string {
    try {
        const u = new URL(url);
        return decodeURI(u.pathname + u.search);
    } catch {
        return url;
    }
}

export function SourceClient({
    source: s,
    documents,
    cursor,
    problems,
    canManage,
}: {
    source: Source;
    documents: Doc[];
    cursor?: string;
    problems: boolean;
    canManage: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const pathname = usePathname();
    const ask = useConfirm();
    const formatDateTime = useFormatDateTime();
    const { pending, refresh, remove } = useSourceActions(() =>
        router.push('/ai-knowledge'),
    );
    const running = isRunning(s);
    useRefreshWhile(running);
    const { rows, paging } = useCursorRows<Doc>({
        initial: documents,
        initialCursor: cursor,
        rowId: (d) => d.id,
        fetchPage: useCallback(
            async (c: string) => {
                const r = await documentsAction(s.id, problems, c);
                return notify(r) ? r.data : null;
            },
            [s.id, problems],
        ),
    });
    const [open, setOpen] = useState<Doc | null>(null);
    const [settings, setSettings] = useState(false);
    const [importing, setImporting] = useState(false);
    /** The entry in the dialog: 'new', or the one to change. */
    const [entry, setEntry] = useState<Doc | 'new' | null>(null);
    const faq = s.kind === 'faq';
    const Icon = KIND_ICONS[s.kind];

    const load = async (d: Doc, then: (d: Doc) => void) => {
        if (!d.excerpt_only) return then(d);
        const r = await documentAction(s.id, d.id);
        if (notify(r)) then(r.data);
    };
    const removeEntry = async (d: Doc) => {
        const ok = await ask({
            title: t('knowledge.entries.deleteTitle'),
            description: d.title,
            confirmLabel: t('knowledge.delete'),
            destructive: true,
        });
        if (ok && notify(await deleteEntryAction(s.id, d.id))) router.refresh();
    };
    const show = (d: Doc) =>
        void load(d, faq && canManage ? setEntry : setOpen);

    return (
        <>
            <PageHeading
                icon={<Icon />}
                title={s.name}
                description={
                    s.kind === 'website'
                        ? s.url
                        : s.kind === 'file'
                          ? `${s.file_name} · ${formatBytes(s.size_bytes, locale)}`
                          : t('knowledge.kinds.faq')
                }
                actions={
                    canManage && (
                        <>
                            {faq ? (
                                <>
                                    <Button onClick={() => setEntry('new')}>
                                        <Plus /> {t('knowledge.entries.add')}
                                    </Button>
                                    <Button
                                        variant="outline"
                                        onClick={() => setImporting(true)}
                                    >
                                        <Upload />{' '}
                                        {t('knowledge.import.button')}
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    disabled={running || pending}
                                    onClick={() => refresh(s)}
                                >
                                    <RefreshCw /> {t('knowledge.refresh')}
                                </Button>
                            )}
                            <Button
                                variant="outline"
                                onClick={() => setSettings(true)}
                            >
                                <Pencil /> {t('knowledge.edit')}
                            </Button>
                            <Button
                                variant="outline"
                                size="icon"
                                aria-label={t('knowledge.delete')}
                                title={t('knowledge.delete')}
                                onClick={() => void remove(s)}
                            >
                                <Trash2 />
                            </Button>
                        </>
                    )
                }
            />
            <div
                className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"
                data-testid="knowledge-state"
                aria-live="polite"
            >
                <StatusBadge source={s} />
                {s.kind !== 'file' && <span>{contentText(t, s)}</span>}
                {s.last_read_at && !faq && (
                    <span>
                        {t('knowledge.detail.lastRead', {
                            when: formatDateTime(s.last_read_at),
                        })}
                    </span>
                )}
                {s.next_read_at && (
                    <span>
                        {t('knowledge.detail.nextRead', {
                            when: formatDateTime(s.next_read_at),
                        })}
                    </span>
                )}
            </div>
            {s.problem && !running && (
                <Alert
                    className="mb-4"
                    variant={s.status === 'failed' ? 'destructive' : 'default'}
                >
                    <AlertDescription>
                        {problemText(t, s.problem)}
                    </AlertDescription>
                </Alert>
            )}
            <ClientDataTable
                rows={rows}
                rowId={(d) => d.id}
                storageKey={faq ? 'ai-knowledge-faq' : 'ai-knowledge-pages'}
                rowTestId="knowledge-document-row"
                paging={paging}
                searchText={(d) => `${d.title} ${d.url ?? ''} ${d.text}`}
                searchPlaceholder={t('knowledge.detail.search')}
                filtered={problems}
                onClearFilters={() => router.replace(pathname)}
                toolbar={
                    s.kind === 'website' &&
                    (problems || s.documents_with_problems > 0) && (
                        <Segmented
                            aria-label={t('knowledge.columns.status')}
                            value={problems ? 'problems' : 'all'}
                            onValueChange={(v) =>
                                router.replace(
                                    v === 'problems'
                                        ? `${pathname}?problems=1`
                                        : pathname,
                                )
                            }
                            options={[
                                {
                                    value: 'all',
                                    label: t('knowledge.detail.all'),
                                },
                                {
                                    value: 'problems',
                                    label: t('knowledge.detail.onlyProblems'),
                                },
                            ]}
                        />
                    )
                }
                onRowClick={show}
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                {running ? <Spinner /> : <Icon />}
                            </EmptyMedia>
                            <EmptyTitle>
                                {faq
                                    ? t('knowledge.entries.empty')
                                    : running
                                      ? t(`knowledge.statuses.${s.status}`)
                                      : t('knowledge.detail.nothing')}
                            </EmptyTitle>
                            {faq && (
                                <EmptyDescription>
                                    {t('knowledge.entries.emptyHint')}
                                </EmptyDescription>
                            )}
                        </EmptyHeader>
                    </Empty>
                }
                columns={[
                    {
                        id: 'title',
                        header: t(
                            faq
                                ? 'knowledge.columns.question'
                                : s.kind === 'file'
                                  ? 'knowledge.kinds.file'
                                  : 'knowledge.columns.page',
                        ),
                        hideable: false,
                        cell: (d) => (
                            <div className="max-w-80 min-w-0">
                                <button
                                    type="button"
                                    onClick={() => show(d)}
                                    className={
                                        faq
                                            ? 'text-left font-medium whitespace-normal hover:underline'
                                            : 'block max-w-full truncate text-left font-medium hover:underline'
                                    }
                                >
                                    {d.title || (d.url && path(d.url))}
                                </button>
                                {d.url && d.title && (
                                    <div className="truncate text-xs text-muted-foreground">
                                        {path(d.url)}
                                    </div>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'text',
                        header: t(
                            faq
                                ? 'knowledge.entries.answer'
                                : 'knowledge.columns.text',
                        ),
                        cell: (d) => (
                            <div className="max-w-xl min-w-48 text-sm whitespace-normal">
                                {d.problem && (
                                    <p className="text-warning">
                                        {problemText(t, d.problem)}
                                    </p>
                                )}
                                {d.text ? (
                                    <p className="line-clamp-2 break-words text-muted-foreground">
                                        {plainText(d.text)}
                                    </p>
                                ) : (
                                    !d.problem && (
                                        <p className="text-muted-foreground">
                                            {t(
                                                d.pending
                                                    ? 'knowledge.statuses.waiting'
                                                    : 'knowledge.detail.noText',
                                            )}
                                        </p>
                                    )
                                )}
                            </div>
                        ),
                    },
                ]}
                rowMenu={(d) =>
                    faq && canManage
                        ? [
                              [
                                  {
                                      id: 'edit',
                                      label: t('knowledge.edit'),
                                      icon: Pencil,
                                      run: () => show(d),
                                  },
                              ],
                              [
                                  {
                                      id: 'delete',
                                      label: t('knowledge.delete'),
                                      icon: Trash2,
                                      danger: true,
                                      run: () => void removeEntry(d),
                                  },
                              ],
                          ]
                        : []
                }
            />
            <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
                <SheetContent className="w-full sm:max-w-2xl">
                    <SheetHeader>
                        <SheetTitle className="break-words">
                            {open?.title || (open?.url && path(open.url))}
                        </SheetTitle>
                        <SheetDescription>
                            {t('knowledge.detail.readText')}
                        </SheetDescription>
                    </SheetHeader>
                    {open && (
                        <div className="grid gap-4 overflow-y-auto px-4 pb-6 text-sm">
                            {open.url && (
                                <a
                                    href={open.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
                                >
                                    <ExternalLink className="size-4" />
                                    {t('knowledge.detail.openPage')}
                                </a>
                            )}
                            {open.problem && (
                                <Alert>
                                    <AlertDescription>
                                        {problemText(t, open.problem)}
                                        {open.text &&
                                            open.read_at &&
                                            open.problem !== 'truncated' &&
                                            ` ${t('knowledge.detail.oldText', { when: formatDateTime(open.read_at) })}`}
                                    </AlertDescription>
                                </Alert>
                            )}
                            <div
                                className="break-words whitespace-pre-line"
                                data-testid="knowledge-text"
                            >
                                {open.text
                                    ? open.text.split('\n').map((line, i) =>
                                          line.startsWith('## ') ? (
                                              <strong
                                                  key={i}
                                                  className="block font-semibold"
                                              >
                                                  {line.slice(3)}
                                              </strong>
                                          ) : (
                                              `${line}\n`
                                          ),
                                      )
                                    : t('knowledge.detail.noText')}
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
            {entry && (
                <EntryDialog
                    source={s.id}
                    entry={entry === 'new' ? null : entry}
                    onClose={() => setEntry(null)}
                />
            )}
            {settings && (
                <SettingsDialog source={s} onClose={() => setSettings(false)} />
            )}
            {importing && (
                <ImportDialog
                    source={s.id}
                    onClose={() => setImporting(false)}
                />
            )}
        </>
    );
}
