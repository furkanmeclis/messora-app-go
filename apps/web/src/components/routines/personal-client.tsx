'use client';

import {
    useEffect,
    useId,
    useRef,
    useState,
    useTransition,
    type KeyboardEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { Check, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDate } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import { lengthOf, MAX_MEMORY } from '@/lib/routines';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { forgetAction, saveMemoryAction, setPersonalAction } from './actions';
import { GreetingHead } from './greeting-card';

type Memory = Schemas['AssistantMemory'];

/** What Ora remembers of the member, and whether it greets them. */
export function PersonalClient({
    personal,
    name,
}: {
    personal: Schemas['AssistantPersonal'];
    name: string;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const [busy, start] = useTransition();
    const [editing, setEditing] = useState<string | null>(null);
    const act = (fn: () => Promise<boolean>) =>
        start(async () => {
            if (await fn()) router.refresh();
        });
    const set = (input: Schemas['AssistantPersonalInput']) =>
        act(async () => notify(await setPersonalAction(input)));
    const save = (id: string | null, text: string, done?: () => void) =>
        act(async () => {
            const ok = notify(await saveMemoryAction(id, text));
            if (ok) done?.();
            return ok;
        });
    const forgetAll = async () => {
        if (
            await ask({
                title: t('routines.personal.removeAllTitle'),
                description: t('routines.personal.removeAllBody'),
                confirmLabel: t('routines.personal.removeAll'),
                destructive: true,
            })
        )
            act(async () => notify(await forgetAction(null)));
    };
    const { memory, memories } = personal;
    return (
        <div className="mx-auto max-w-[860px]">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
                {t('routines.personal.subtitle')}
            </p>
            <Section
                title={t('routines.personal.memoryTitle')}
                hint={t('routines.personal.memoryHint')}
                action={
                    memories.length > 1 && (
                        <Button
                            variant="link"
                            size="sm"
                            className="px-0 text-destructive"
                            disabled={busy}
                            onClick={forgetAll}
                        >
                            <Trash2 /> {t('routines.personal.removeAll')}
                        </Button>
                    )
                }
            >
                <Choice
                    label={t('routines.personal.memoryLabel')}
                    hint={t(
                        memory
                            ? 'routines.personal.memoryOn'
                            : memories.length > 0
                              ? 'routines.personal.memoryOff'
                              : 'routines.personal.memoryNone',
                    )}
                    checked={memory}
                    disabled={busy}
                    onChange={(on) => set({ memory: on })}
                />
                {memories.length > 0 && (
                    <ul
                        className={cn(
                            'divide-y border-t',
                            !memory && 'opacity-55',
                        )}
                        data-testid="memories"
                    >
                        {memories.map((m) => (
                            <li key={m.id} className="py-3">
                                {editing === m.id ? (
                                    <EditMemory
                                        m={m}
                                        busy={busy}
                                        onSave={(text) =>
                                            save(m.id, text, () =>
                                                setEditing(null),
                                            )
                                        }
                                        onCancel={() => setEditing(null)}
                                    />
                                ) : (
                                    <ShownMemory
                                        m={m}
                                        busy={busy}
                                        onEdit={() => setEditing(m.id)}
                                        onForget={() =>
                                            act(async () =>
                                                notify(
                                                    await forgetAction(m.id),
                                                ),
                                            )
                                        }
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                )}
                {memory && memories.length === 0 && (
                    <div className="border-t py-5">
                        <p className="text-sm font-medium">
                            {t('routines.personal.empty')}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {t('routines.personal.emptyHint')}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {(['idea1', 'idea2', 'idea3'] as const).map((k) => (
                                <Button
                                    key={k}
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() =>
                                        save(null, t(`routines.personal.${k}`))
                                    }
                                >
                                    <Plus /> {t(`routines.personal.${k}`)}
                                </Button>
                            ))}
                        </div>
                    </div>
                )}
                {memory && <AddMemory busy={busy} onAdd={save} />}
            </Section>
            <Section
                title={t('routines.personal.greetingTitle')}
                hint={t('routines.personal.greetingHint')}
                className="border-t"
            >
                <Choice
                    label={t('routines.personal.greetingLabel')}
                    hint={t('routines.personal.greetingWhen')}
                    checked={personal.greeting}
                    disabled={busy}
                    onChange={(greeting) => set({ greeting })}
                />
                <figure
                    className={cn(!personal.greeting && 'opacity-55')}
                    data-testid="greeting-sample"
                >
                    <figcaption className="sr-only">
                        {t('routines.personal.sample')}
                    </figcaption>
                    <div className="flex items-center gap-3 rounded-2xl border bg-muted/50 px-4 py-3">
                        <GreetingHead name={name} level="p">
                            {t('routines.personal.sampleText')}
                        </GreetingHead>
                    </div>
                </figure>
                <p className="mt-2 text-xs text-muted-foreground">
                    {t('routines.personal.greetingOnce')}
                </p>
            </Section>
        </div>
    );
}

/** A part of the page: its name on the left, what can be set on the right. */
function Section({
    title,
    hint,
    action,
    className,
    children,
}: {
    title: string;
    hint: string;
    action?: React.ReactNode;
    className?: string;
    children: React.ReactNode;
}) {
    const id = useId();
    return (
        <section
            aria-labelledby={id}
            className={cn(
                'grid gap-x-10 gap-y-4 py-8 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]',
                className,
            )}
        >
            <div>
                <h2 id={id} className="font-semibold">
                    {title}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
                {action && <div className="mt-3">{action}</div>}
            </div>
            <div className="min-w-0">{children}</div>
        </section>
    );
}

function Choice({
    label,
    hint,
    checked,
    disabled,
    onChange,
}: {
    label: string;
    hint: string;
    checked: boolean;
    disabled: boolean;
    onChange: (on: boolean) => void;
}) {
    const id = useId();
    return (
        <div className="flex items-center justify-between gap-4 pb-5">
            <div className="min-w-0">
                <Label htmlFor={id}>{label}</Label>
                <p
                    id={`${id}-hint`}
                    className="mt-1 text-xs text-muted-foreground"
                >
                    {hint}
                </p>
            </div>
            <Switch
                id={id}
                aria-describedby={`${id}-hint`}
                checked={checked}
                disabled={disabled}
                onCheckedChange={onChange}
            />
        </div>
    );
}

function ShownMemory({
    m,
    busy,
    onEdit,
    onForget,
}: {
    m: Memory;
    busy: boolean;
    onEdit: () => void;
    onForget: () => void;
}) {
    const t = useT();
    const date = useFormatDate();
    const text = useRef<HTMLParagraphElement>(null);
    const [all, setAll] = useState(false);
    const [long, setLong] = useState(false);
    // Two lines are shown; whether that is all depends on the width.
    useEffect(() => {
        const el = text.current;
        if (!el || all) return;
        const seen = new ResizeObserver(() =>
            setLong(el.scrollHeight > el.clientHeight + 1),
        );
        seen.observe(el);
        return () => seen.disconnect();
    }, [all, m.text]);
    const when = date(m.created_at ?? m.updated_at);
    return (
        <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
                <p
                    ref={text}
                    className={cn(
                        'text-sm wrap-anywhere whitespace-pre-line',
                        !all && 'line-clamp-2',
                    )}
                >
                    {m.text}
                </p>
                {(long || all) && (
                    <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        aria-expanded={all}
                        onClick={() => setAll(!all)}
                    >
                        {t(
                            all
                                ? 'routines.personal.showLess'
                                : 'routines.personal.showAll',
                        )}
                    </Button>
                )}
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {m.source === 'chat'
                        ? t('routines.personal.fromChat', { when })
                        : m.source === 'member'
                          ? t('routines.personal.fromYou', { when })
                          : when}
                </p>
            </div>
            <Button
                size="icon"
                variant="ghost"
                disabled={busy}
                aria-label={`${t('routines.personal.edit')}: ${m.text}`}
                title={t('routines.personal.edit')}
                onClick={onEdit}
            >
                <Pencil />
            </Button>
            <Button
                size="icon"
                variant="ghost"
                disabled={busy}
                aria-label={`${t('routines.personal.remove')}: ${m.text}`}
                title={t('routines.personal.remove')}
                onClick={onForget}
            >
                <Trash2 />
            </Button>
        </div>
    );
}

const fits = (text: string) =>
    text.trim() !== '' && lengthOf(text.trim()) <= MAX_MEMORY;

/** Enter does it, Shift+Enter is a new line, Esc gives up. */
function onKeys(done: () => void, cancel?: () => void) {
    return (e: KeyboardEvent) => {
        // Enter and Esc of an input method belong to the word being written.
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            done();
        } else if (e.key === 'Escape' && cancel) {
            e.preventDefault();
            cancel();
        }
    };
}

function Length({ id, text }: { id: string; text: string }) {
    const t = useT();
    const vars = { count: lengthOf(text.trim()), max: MAX_MEMORY };
    return (
        <span
            id={id}
            className={cn(
                'flex-1 text-xs text-muted-foreground tabular-nums',
                vars.count > MAX_MEMORY && 'font-medium text-destructive',
            )}
        >
            <span aria-hidden>{t('routines.personal.length', vars)}</span>
            <span className="sr-only">
                {t('routines.personal.lengthLabel', vars)}
            </span>
        </span>
    );
}

function EditMemory({
    m,
    busy,
    onSave,
    onCancel,
}: {
    m: Memory;
    busy: boolean;
    onSave: (text: string) => void;
    onCancel: () => void;
}) {
    const t = useT();
    const id = useId();
    const [text, setText] = useState(m.text);
    const save = () => {
        if (!busy && fits(text)) onSave(text);
    };
    return (
        <form
            className="space-y-2"
            onSubmit={(e) => {
                e.preventDefault();
                save();
            }}
        >
            <Textarea
                autoFocus
                rows={1}
                className="min-h-0 resize-none wrap-anywhere"
                aria-label={t('routines.personal.edit')}
                aria-describedby={id}
                aria-invalid={lengthOf(text.trim()) > MAX_MEMORY || undefined}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onFocus={(e) =>
                    e.target.setSelectionRange(text.length, text.length)
                }
                onKeyDown={onKeys(save, onCancel)}
            />
            <div className="flex flex-wrap items-center gap-2">
                <Length id={id} text={text} />
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={onCancel}
                >
                    {t('common.cancel')} <Kbd aria-hidden>Esc</Kbd>
                </Button>
                <Button type="submit" size="sm" disabled={busy || !fits(text)}>
                    <Check /> {t('routines.save')} <Kbd aria-hidden>⏎</Kbd>
                </Button>
            </div>
        </form>
    );
}

/** A text over one line of the box has its buttons below. */
const LONG = 60;

function AddMemory({
    busy,
    onAdd,
}: {
    busy: boolean;
    onAdd: (id: null, text: string, done: () => void) => void;
}) {
    const t = useT();
    const id = useId();
    const [text, setText] = useState('');
    const long = text.length > LONG || text.includes('\n');
    const add = () => {
        // What was written meanwhile stays.
        if (!busy && fits(text))
            onAdd(null, text, () =>
                setText((now) => (now === text ? '' : now)),
            );
    };
    return (
        <form
            className="flex flex-wrap items-center justify-end gap-2 border-t pt-3"
            onSubmit={(e) => {
                e.preventDefault();
                add();
            }}
        >
            <Textarea
                rows={1}
                className={cn(
                    'min-h-0 min-w-0 resize-none wrap-anywhere',
                    long ? 'basis-full' : 'w-auto flex-1',
                )}
                aria-label={t('routines.personal.add')}
                aria-describedby={long ? id : undefined}
                aria-invalid={lengthOf(text.trim()) > MAX_MEMORY || undefined}
                placeholder={t('routines.personal.placeholder')}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeys(add)}
            />
            {long && <Length id={id} text={text} />}
            <Button
                type="submit"
                variant="outline"
                disabled={busy || lengthOf(text.trim()) > MAX_MEMORY}
                aria-label={t('routines.personal.add')}
            >
                <Plus /> {t('routines.add')}
            </Button>
        </form>
    );
}
