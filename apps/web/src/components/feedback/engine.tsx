'use client';

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import { createPortal } from 'react-dom';
import {
    CircleCheck,
    MessageSquareHeart,
    Pin,
    PinOff,
    Undo2,
    X,
} from 'lucide-react';
import { SidePanel, useOnlySidePanel } from '@/components/side-panel';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useSheetPin } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { cn } from 'cn';
import { useBeside } from '@/hooks/use-dock';
import { useT } from '@/i18n/client';
import { busyPath, quiet, type Form } from '@/lib/feedback';
import type { Translate } from '@/i18n/translate';
import { moduleName } from '@/lib/feedback-modules';
import type { Schemas } from '@/lib/types';
import {
    claimInvitationAction,
    feedbackFormAction,
    feedbackStateAction,
    laterAction,
} from './actions';
import { FrequencyField } from './frequency';
import { onAssistantWork, useChatPlace } from './in-chat';
import { emptyDraft, ListingForm, SurveyForm, type Draft } from './survey-form';
import { useModuleUsage } from './usage';

type State = Schemas['FeedbackState'];

const OPEN_EVENT = 'messora:feedback-panel';
/** A page settles before an invitation is thought of. */
const FIRST_LOOK_MS = 20_000;
const LOOK_MS = 5_000;

/* Whether there is a form to open: the help menu asks, outside the panel. */
let available = false;
const listeners = new Set<() => void>();
function setAvailable(v: boolean) {
    available = v;
    listeners.forEach((l) => l());
}

/** True while the person may open a form of the feedback engine. */
export function useFeedbackForms(): boolean {
    return useSyncExternalStore(
        (l) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
        () => available,
        () => false,
    );
}

/** Opens the forms (the help menu). */
export function openFeedbackPanel() {
    window.dispatchEvent(new Event(OPEN_EVENT));
}

/** What is open and written, kept in the browser tab across a reload. */
type Kept = {
    view: 'closed' | 'card' | 'panel';
    form: Form | null;
    invited: boolean;
    /** The card stands in the assistant's chat while one is open. */
    inChat: boolean;
    draft: Draft;
    listingText: string;
};
const NOTHING: Kept = {
    view: 'closed',
    form: null,
    invited: false,
    inChat: false,
    draft: { parts: [], files: [] },
    listingText: '',
};

function load(key: string): Kept {
    try {
        const raw = sessionStorage.getItem(key);
        return raw ? { ...NOTHING, ...(JSON.parse(raw) as Kept) } : NOTHING;
    } catch {
        return NOTHING;
    }
}

function save(key: string, v: Kept) {
    try {
        if (v === NOTHING) sessionStorage.removeItem(key);
        else
            sessionStorage.setItem(
                key,
                JSON.stringify({
                    ...v,
                    draft: {
                        ...v.draft,
                        // A local preview ends with the page; the uploaded
                        // picture is still there.
                        files: v.draft.files.map((f) => ({
                            ...f,
                            preview:
                                f.preview && `/bff/support-attachments/${f.id}`,
                        })),
                    },
                }),
            );
    } catch {
        // Storage blocked or full: it stays until the page is left.
    }
}

const WINDOWS =
    '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]';
/** Whether another window is open: a dialog, a menu, another offer. */
const otherWindow = () => !!document.querySelector(WINDOWS);

/** Whether somebody writes: a field with the focus or an unsent text. */
function writing(): boolean {
    const el = document.activeElement;
    if (
        el instanceof HTMLElement &&
        (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
    )
        return true;
    return unsent('#page');
}

/**
 * Whether a text stands in a field that was not sent. The chat measures its
 * field's height with a hidden copy, which is never empty.
 */
function unsent(within: string): boolean {
    return [
        ...document.querySelectorAll<HTMLElement>(
            `${within} textarea:not([aria-hidden="true"]), ${within} [contenteditable="true"]`,
        ),
    ].some(
        (f) =>
            (f instanceof HTMLTextAreaElement
                ? f.value
                : (f.textContent ?? '')
            ).trim() !== '',
    );
}

/**
 * The feedback engine in the panel's layout: counts module use, shows an
 * invitation in a quiet moment, and the form beside the page, which stays
 * in use. What was written stays while the panel is closed and from page
 * to page.
 */
export function FeedbackEngine({ userId }: { userId: string }) {
    const t = useT();
    const key = `messora:feedback:${userId}`;
    const path = usePathname();
    const beside = useBeside();
    const [pinned, setPinned] = useSheetPin();
    const [state, setState] = useState<State | null>(null);
    const [kept, setKept] = useState<Kept>(NOTHING);
    const [sent, setSent] = useState(false);
    const keep = useCallback(
        (patch: Partial<Kept> | null) =>
            setKept((k) => {
                const next = patch ? { ...k, ...patch } : NOTHING;
                save(key, next);
                return next;
            }),
        [key],
    );
    const open = !!state?.enabled && kept.view === 'panel';
    const close = useCallback(() => keep({ view: 'closed' }), [keep]);
    useOnlySidePanel('feedback', open, close);
    useModuleUsage(!!state?.enabled);

    useEffect(() => {
        let gone = false;
        void feedbackStateAction().then((s) => {
            if (gone || !s?.enabled) return;
            setState(s);
            setKept(load(key));
            setAvailable(s.forms.length > 0);
        });
        return () => {
            gone = true;
            setAvailable(false);
        };
    }, [key]);

    useEffect(() => {
        const show = () => {
            setSent(false);
            keep({ view: 'panel' });
        };
        window.addEventListener(OPEN_EVENT, show);
        return () => window.removeEventListener(OPEN_EVENT, show);
    }, [keep]);

    const where = useRef(path);
    useEffect(() => {
        where.current = path;
    }, [path]);
    // In the assistant's chat the invitation may come right after a finished
    // piece of work. The chat's field has the focus then, so only a text that
    // was not sent counts as writing; the rest of the rules is the same.
    const place = useChatPlace();
    const mayAsk = !!state?.invitation_due && kept.view === 'closed';
    useEffect(() => {
        if (!mayAsk) return;
        let asking = false;
        return onAssistantWork(() => {
            const page = where.current;
            if (
                asking ||
                !place ||
                document.visibilityState !== 'visible' ||
                (page !== '/assistant' && busyPath(page)) ||
                unsent('body') ||
                [...document.querySelectorAll(WINDOWS)].some(
                    (w) => !w.contains(place),
                )
            )
                return;
            asking = true;
            void claimInvitationAction().then((form) => {
                setState((s) => s && { ...s, invitation_due: false });
                if (form)
                    keep({
                        view: 'card',
                        form,
                        invited: true,
                        inChat: true,
                        draft: emptyDraft(),
                    });
            });
        });
    }, [mayAsk, place, keep]);

    // The invitation: once one is due, look for a quiet moment, then take
    // it. Taking it is what counts, so it is never taken and not shown.
    const due = !!state?.invitation_due && kept.view === 'closed';
    useEffect(() => {
        if (!due) return;
        let lastKey = 0;
        let asking = false;
        const from = Date.now() + FIRST_LOOK_MS;
        const onKey = () => (lastKey = Date.now());
        const look = () => {
            if (asking || Date.now() < from) return;
            if (
                !quiet({
                    path: where.current,
                    visible: document.visibilityState === 'visible',
                    window: otherWindow(),
                    writing: writing(),
                    sinceKeyMs: Date.now() - lastKey,
                })
            )
                return;
            asking = true;
            void claimInvitationAction().then((form) => {
                setState((s) => s && { ...s, invitation_due: false });
                if (form)
                    keep({
                        view: 'card',
                        form,
                        invited: true,
                        draft: emptyDraft(),
                    });
            });
        };
        const timer = setInterval(look, LOOK_MS);
        window.addEventListener('keydown', onKey, true);
        return () => {
            clearInterval(timer);
            window.removeEventListener('keydown', onKey, true);
        };
    }, [due, keep]);

    if (!state?.enabled) return null;
    const { form } = kept;
    const done = (s?: State) => {
        kept.draft.files.forEach(
            (f) =>
                f.preview?.startsWith('blob:') &&
                URL.revokeObjectURL(f.preview),
        );
        keep(null);
        keep({ view: 'panel' });
        setSent(true);
        if (s) {
            setState(s);
            setAvailable(s.forms.length > 0);
        } else {
            void feedbackStateAction().then((v) => v && setState(v));
        }
    };
    const answer = () => keep({ view: 'panel' });
    const later = () => {
        keep(null);
        void laterAction();
    };
    return (
        <>
            {kept.view === 'card' &&
                form &&
                (kept.inChat && place
                    ? createPortal(
                          <Invitation
                              inChat
                              form={form}
                              onAnswer={answer}
                              onLater={later}
                          />,
                          place,
                      )
                    : !busyPath(path) && (
                          <Invitation
                              form={form}
                              onAnswer={answer}
                              onLater={later}
                          />
                      ))}
            <SidePanel
                dock="sheet"
                beside={beside}
                open={open}
                onClose={close}
                title={t('feedback.panel.title')}
                testId="feedback-panel"
                pinned={pinned}
            >
                <div className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <MessageSquareHeart className="size-4" />
                    </span>
                    <h2 className="min-w-0 flex-1 truncate font-semibold">
                        {title(t, form) ?? t('feedback.panel.title')}
                    </h2>
                    {form && !kept.invited && !sent && (
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('feedback.panel.back')}
                            title={t('feedback.panel.back')}
                            onClick={() =>
                                keep({ form: null, draft: emptyDraft() })
                            }
                        >
                            <Undo2 />
                        </Button>
                    )}
                    {beside && (
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t('common.pinPanel')}
                            aria-pressed={pinned}
                            title={t(
                                pinned
                                    ? 'common.unpinPanel'
                                    : 'common.pinPanel',
                            )}
                            onClick={() => setPinned(!pinned)}
                            data-testid="feedback-pin"
                        >
                            {pinned ? <PinOff /> : <Pin />}
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('feedback.panel.close')}
                        onClick={close}
                        data-testid="feedback-close"
                    >
                        <X />
                    </Button>
                </div>
                <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain p-4">
                    {sent ? (
                        <div
                            className="grid justify-items-center gap-3 py-8 text-center"
                            role="status"
                            data-testid="feedback-thanks"
                        >
                            <CircleCheck className="size-10 text-success" />
                            <p className="font-medium">
                                {t('feedback.panel.thanks')}
                            </p>
                            {state.forms.length > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSent(false)}
                                >
                                    {t('feedback.panel.another')}
                                </Button>
                            )}
                        </div>
                    ) : !form ? (
                        <Chooser
                            state={state}
                            onForm={(f) =>
                                keep({
                                    form: f,
                                    invited: false,
                                    draft: emptyDraft(),
                                })
                            }
                        />
                    ) : (
                        <>
                            <p className="text-sm text-muted-foreground">
                                {form.kind === 'listing'
                                    ? null
                                    : `${t('feedback.panel.use')} ${t('feedback.panel.private')}`}
                            </p>
                            {form.listing ? (
                                <ListingForm
                                    listing={form.listing}
                                    text={kept.listingText}
                                    onText={(listingText) =>
                                        keep({ listingText })
                                    }
                                    onSent={() => done()}
                                />
                            ) : (
                                <SurveyForm
                                    form={form}
                                    invited={kept.invited}
                                    limits={state.attachments}
                                    draft={kept.draft}
                                    onDraft={(draft) => keep({ draft })}
                                    onSent={done}
                                />
                            )}
                        </>
                    )}
                    <div className="border-t pt-4">
                        <FrequencyField
                            value={state.frequency}
                            onChange={(frequency) =>
                                setState({
                                    ...state,
                                    frequency,
                                    invitation_due: false,
                                })
                            }
                        />
                    </div>
                </div>
            </SidePanel>
        </>
    );
}

/** The heading of a form about one module: its name. */
function title(t: Translate, form: Form | null): string | undefined {
    const about = form?.parts.length === 1 ? form.parts[0]?.module : null;
    return about ? moduleName(t, about) : undefined;
}

/** The small card that asks first; the form never opens by itself. */
function Invitation({
    form,
    inChat = false,
    onAnswer,
    onLater,
}: {
    form: Form;
    inChat?: boolean;
    onAnswer: () => void;
    onLater: () => void;
}) {
    const t = useT();
    return (
        <section
            aria-labelledby="feedback-invite-title"
            data-testid="feedback-invite"
            data-kind={form.kind}
            data-in-chat={inChat || undefined}
            style={
                inChat
                    ? undefined
                    : {
                          right: 'calc(1rem + var(--dock-assistant, 0px) + var(--dock-sheet, 0px))',
                      }
            }
            className={cn(
                'rounded-xl border bg-card p-4 text-card-foreground',
                inChat
                    ? 'max-w-md'
                    : 'fixed bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))] shadow-lg',
            )}
        >
            <div className="flex gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <MessageSquareHeart className="size-5" />
                </span>
                <div className="grid gap-1" role="status">
                    <p
                        id="feedback-invite-title"
                        className="text-sm font-semibold"
                    >
                        {t('feedback.invite.title')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        {t(`feedback.invite.${form.kind}`, {
                            module: title(t, form) ?? '',
                        })}
                    </p>
                </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={onLater}
                    data-testid="feedback-later"
                >
                    {t('feedback.invite.later')}
                </Button>
                <Button
                    size="sm"
                    onClick={onAnswer}
                    data-testid="feedback-answer"
                >
                    {t('feedback.invite.answer')}
                </Button>
            </div>
        </section>
    );
}

/** What to give feedback on, when the person opens the panel. */
function Chooser({
    state,
    onForm,
}: {
    state: State;
    onForm: (f: Form) => void;
}) {
    const t = useT();
    const path = usePathname();
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState('');
    const pick = async (
        kind: 'module' | 'general' | 'listing',
        module?: string,
    ) => {
        setBusy(true);
        setFailed('');
        const r = await feedbackFormAction(kind, module);
        setBusy(false);
        if (r.ok) onForm(r.data);
        else setFailed(r.message || t('feedback.panel.failed'));
    };
    return (
        <div className="grid gap-4" data-testid="feedback-chooser" key={path}>
            <p className="font-medium">{t('feedback.panel.choose')}</p>
            {state.forms.includes('module') && (
                <div className="grid gap-2">
                    <span className="text-sm text-muted-foreground">
                        {t('feedback.panel.module')}
                    </span>
                    <Select
                        value=""
                        disabled={busy}
                        onValueChange={(v) => void pick('module', v)}
                    >
                        <SelectTrigger
                            className="w-full"
                            aria-label={t('feedback.panel.pickModule')}
                            data-testid="feedback-module"
                        >
                            <SelectValue
                                placeholder={t('feedback.panel.pickModule')}
                            />
                        </SelectTrigger>
                        <SelectContent>
                            {state.modules.map((m) => (
                                <SelectItem key={m} value={m}>
                                    {moduleName(t, m)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
            {(['general', 'listing'] as const)
                .filter((k) => state.forms.includes(k))
                .map((k) => (
                    <Button
                        key={k}
                        variant="outline"
                        className="justify-start"
                        disabled={busy}
                        onClick={() => void pick(k)}
                        data-testid={`feedback-pick-${k}`}
                    >
                        {t(`feedback.panel.${k}`)}
                    </Button>
                ))}
            {busy && <Spinner />}
            {failed && (
                <p role="alert" className="text-sm text-destructive">
                    {failed}
                </p>
            )}
        </div>
    );
}
