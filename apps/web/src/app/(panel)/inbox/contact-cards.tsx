'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Plus, RefreshCw, TriangleAlert } from 'lucide-react';
import {
    useDisplayPrefs,
    useFormatDateTime,
} from '@/components/display-preferences';
import { ExtensionIcon } from '@/components/extension-icon';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DateTimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useLocale, useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { pointName, syncErrorKey } from '@/lib/extension-tools';
import { storeMoney, webLink } from '@/lib/stores';
import { zonedToUtc } from '@/lib/timezone';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { post } from './inbox-live';

type Card = Schemas['ContactCard'];
type Point = Schemas['ContactCardAction'];

const failure = (err: unknown) => (err instanceof Error ? err.message : '');

/**
 * The customer's records in connected systems (a CRM), beside the
 * conversation: shown as last read, read again when the panel opens, with
 * what may be written there.
 */
export function ContactCards({
    conversationId,
    initial,
    contactName,
}: {
    conversationId: string;
    initial: Card[];
    contactName: string;
}) {
    const [cards, setCards] = useState(initial);
    const [reading, setReading] = useState(true);
    const alive = useRef(true);

    const refresh = useCallback(
        async (force: boolean) => {
            setReading(true);
            try {
                const next = await post<Card[]>(
                    `conversations/${conversationId}/cards`,
                    { force },
                );
                if (alive.current) setCards(next);
            } catch {
                // The last known card stays; the button reads it again.
            }
            if (alive.current) setReading(false);
        },
        [conversationId],
    );
    useEffect(() => {
        alive.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the systems when the panel opens
        void refresh(false);
        return () => {
            alive.current = false;
        };
    }, [refresh]);

    return (
        <div className="space-y-3" data-testid="contact-cards">
            {cards.map((c) => (
                <CustomerCard
                    key={c.connection_id}
                    conversationId={conversationId}
                    card={c}
                    reading={reading}
                    contactName={contactName}
                    onRefresh={() => refresh(true)}
                />
            ))}
        </div>
    );
}

function CustomerCard({
    conversationId,
    card: c,
    reading,
    contactName,
    onRefresh,
}: {
    conversationId: string;
    card: Card;
    reading: boolean;
    contactName: string;
    onRefresh: () => Promise<void>;
}) {
    const t = useT();
    const formatDate = useFormatDateTime();
    const [open, setOpen] = useState<string | null>(null);
    const link = webLink(c.url);
    const never = !c.synced_at;
    const lost = c.connection_status !== 'active';
    const problem = lost ? c.connection_error || 'auth' : c.refresh_error || '';
    const point =
        open === null
            ? undefined
            : c.found || c.ambiguous
              ? c.actions.find((a) => a.id === open)
              : c.create;
    return (
        <section
            className="space-y-3 rounded-xl border bg-card p-3 text-sm"
            aria-label={c.label}
            data-testid="contact-card"
        >
            <header className="flex items-center gap-2">
                <ExtensionIcon svg={c.icon_svg} className="size-6 rounded-md" />
                <h3 className="min-w-0 flex-1 truncate font-medium">
                    {c.label}
                </h3>
                <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    disabled={reading}
                    onClick={() => void onRefresh()}
                    aria-label={t('inbox.cards.refresh')}
                    title={t('inbox.cards.refresh')}
                >
                    <RefreshCw
                        className={cn(
                            reading &&
                                'animate-spin motion-reduce:animate-none',
                        )}
                    />
                </Button>
            </header>
            {problem && !reading && (
                <p
                    className="flex items-start gap-1.5 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300"
                    data-testid="contact-card-problem"
                >
                    <TriangleAlert
                        aria-hidden
                        className="mt-0.5 size-3.5 shrink-0"
                    />
                    <span>
                        {t(syncErrorKey(problem) as MessageKey)}
                        {!never && ` ${t('inbox.cards.lastKnown')}`}
                    </span>
                </p>
            )}
            {never && reading ? (
                <div className="space-y-2" aria-hidden>
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-4 w-2/3" />
                </div>
            ) : c.ambiguous ? (
                <p className="text-muted-foreground">
                    {t('inbox.cards.ambiguous')}
                </p>
            ) : (
                !c.found &&
                !problem && (
                    <p className="text-muted-foreground">
                        {t('inbox.cards.notFound')}
                    </p>
                )
            )}
            {c.fields.length > 0 && <Fields fields={c.fields} />}
            {link && (
                <Button asChild size="sm" variant="outline" className="w-full">
                    <a href={link} target="_blank" rel="noopener noreferrer">
                        <ExternalLink /> {t('inbox.cards.open')}
                    </a>
                </Button>
            )}
            {point ? (
                <ActionForm
                    key={point.id}
                    conversationId={conversationId}
                    connectionId={c.connection_id}
                    point={point}
                    initial={
                        point.id === c.create?.id ? { name: contactName } : {}
                    }
                    onClose={() => setOpen(null)}
                    onDone={onRefresh}
                />
            ) : (
                !lost &&
                !never && (
                    <div className="flex flex-wrap gap-1.5">
                        {(c.found || c.ambiguous
                            ? c.actions
                            : c.create
                              ? [c.create]
                              : []
                        ).map((a) => (
                            <Button
                                key={a.id}
                                size="sm"
                                variant="secondary"
                                onClick={() => setOpen(a.id)}
                                data-testid={`card-action-${a.id}`}
                            >
                                <Plus /> {pointName(a.label)}
                            </Button>
                        ))}
                    </div>
                )
            )}
            {c.synced_at && (
                <p className="text-xs text-muted-foreground">
                    {t('inbox.cards.asOf', { time: formatDate(c.synced_at) })}
                </p>
            )}
        </section>
    );
}

function Fields({ fields }: { fields: Schemas['ContactCardField'][] }) {
    const locale = useLocale();
    const formatDate = useFormatDateTime();
    return (
        <dl className="space-y-1.5">
            {fields.map((f) =>
                f.type === 'note' ? (
                    <div key={f.key} className="space-y-0.5">
                        <dt className="text-xs text-muted-foreground">
                            {f.label}
                            {f.at && ` · ${formatDate(f.at)}`}
                        </dt>
                        <dd className="rounded-md bg-muted/60 p-2 break-words whitespace-pre-wrap">
                            {f.value}
                        </dd>
                    </div>
                ) : (
                    <div
                        key={f.key}
                        className="flex items-start justify-between gap-3"
                    >
                        <dt className="shrink-0 text-muted-foreground">
                            {f.label}
                        </dt>
                        <dd className="min-w-0 text-right break-words">
                            {f.type === 'badge' ? (
                                <Badge
                                    variant="secondary"
                                    className="max-w-full whitespace-normal"
                                >
                                    {f.value}
                                </Badge>
                            ) : f.type === 'datetime' ? (
                                <span className="tabular-nums">
                                    {formatDate(f.at)}
                                </span>
                            ) : f.type === 'money' ? (
                                <span className="tabular-nums">
                                    {storeMoney(
                                        f.value,
                                        f.currency ?? '',
                                        locale,
                                    )}
                                    {f.detail && (
                                        <span className="block text-xs text-muted-foreground">
                                            {f.detail}
                                        </span>
                                    )}
                                </span>
                            ) : (
                                f.value
                            )}
                        </dd>
                    </div>
                ),
            )}
        </dl>
    );
}

const NONE = '__none';

/** What an action needs, and running it. */
function ActionForm({
    conversationId,
    connectionId,
    point,
    initial,
    onClose,
    onDone,
}: {
    conversationId: string;
    connectionId: string;
    point: Point;
    initial: Record<string, string>;
    onClose: () => void;
    onDone: () => Promise<void>;
}) {
    const t = useT();
    const { timeZone } = useDisplayPrefs();
    const [values, setValues] = useState<Record<string, string>>(() =>
        Object.fromEntries(
            point.params.map((p) => [p.key, initial[p.key] ?? p.default ?? '']),
        ),
    );
    const [error, setError] = useState('');
    const [busy, start] = useTransition();
    const missing = point.params.some((p) => p.required && !values[p.key]);
    const empty =
        point.params.length > 0 && Object.values(values).every((v) => !v);
    const run = () =>
        start(async () => {
            const params: Record<string, string> = {};
            for (const p of point.params) {
                const v = values[p.key]?.trim();
                if (v)
                    params[p.key] =
                        p.type === 'datetime'
                            ? (zonedToUtc(v, timeZone)?.toISOString() ?? v)
                            : v;
            }
            try {
                const r = await post<Schemas['ExtensionOperation']>(
                    `conversations/${conversationId}/cards/${connectionId}`,
                    { action: point.id, params },
                );
                if (r.status === 'failed') {
                    setError(t(syncErrorKey(r.error_code ?? '') as MessageKey));
                    return;
                }
                toast.success(
                    t(
                        r.status === 'done'
                            ? 'inbox.cards.done'
                            : 'inbox.cards.pending',
                    ),
                );
                onClose();
                void onDone();
            } catch (err) {
                setError(failure(err) || t('errors.API_UNREACHABLE'));
            }
        });
    return (
        <form
            className="space-y-3 rounded-lg border bg-muted/40 p-3"
            data-testid="card-action-form"
            onSubmit={(e) => {
                e.preventDefault();
                if (!missing && !empty) run();
            }}
        >
            <p className="font-medium">{pointName(point.label)}</p>
            {point.params.map((p) => {
                const id = `card-${point.id}-${p.key}`;
                const value = values[p.key] ?? '';
                const set = (v: string) => {
                    setError('');
                    setValues((x) => ({ ...x, [p.key]: v }));
                };
                return (
                    <div key={p.key} className="space-y-1.5">
                        <Label htmlFor={id}>
                            {p.label}
                            {!p.required && (
                                <span className="font-normal text-muted-foreground">
                                    ({t('market.connections.optional')})
                                </span>
                            )}
                        </Label>
                        {p.type === 'select' ? (
                            <Select
                                value={value || (p.required ? '' : NONE)}
                                onValueChange={(v) => set(v === NONE ? '' : v)}
                            >
                                <SelectTrigger
                                    id={id}
                                    size="sm"
                                    className="w-full"
                                >
                                    <SelectValue
                                        placeholder={t('common.select')}
                                    />
                                </SelectTrigger>
                                <SelectContent>
                                    {!p.required && (
                                        <SelectItem value={NONE}>
                                            {t('inbox.cards.none')}
                                        </SelectItem>
                                    )}
                                    {p.options.map((o) => (
                                        <SelectItem
                                            key={o.value}
                                            value={o.value}
                                        >
                                            {o.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : p.type === 'datetime' ? (
                            <DateTimePicker
                                id={id}
                                value={value}
                                onValueChange={set}
                            />
                        ) : p.type === 'textarea' ? (
                            <Textarea
                                id={id}
                                rows={3}
                                maxLength={p.max_length}
                                value={value}
                                onChange={(e) => set(e.target.value)}
                            />
                        ) : (
                            <Input
                                id={id}
                                maxLength={p.max_length}
                                value={value}
                                onChange={(e) => set(e.target.value)}
                            />
                        )}
                        {p.help && p.type !== 'datetime' && (
                            <p className="text-xs text-muted-foreground">
                                {p.help}
                            </p>
                        )}
                    </div>
                );
            })}
            {error && (
                <p role="alert" className="text-xs text-destructive">
                    {error}
                </p>
            )}
            <div className="flex justify-end gap-2">
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={onClose}
                >
                    {t('common.cancel')}
                </Button>
                <Button
                    type="submit"
                    size="sm"
                    disabled={busy || missing || empty}
                    data-testid="card-action-save"
                >
                    {busy && <Spinner />} {t('common.save')}
                </Button>
            </div>
        </form>
    );
}
