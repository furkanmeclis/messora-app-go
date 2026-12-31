'use client';

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type RefObject,
} from 'react';
import { Minus } from 'lucide-react';
import { OraLive } from '@/components/ora/ora-icon';
import { tellOra } from '@/components/ora/ora-live';
import {
    RESYNCED,
    useRealtimeEvents,
    useRealtimeState,
} from '@/components/realtime';
import { Button } from '@/components/ui/button';
import { useWritingBeside } from '@/hooks/use-writing';
import { useT } from '@/i18n/client';
import {
    afterMessages,
    changesColleagueQuestions,
    forMe,
    unread,
    type ColleagueQuestion,
} from '@/lib/colleague-questions';
import { seenColleagueQuestionsAction } from './actions';
import { MyQuestion, QuestionForMe } from './question-card';
import {
    reloadColleagueQuestions,
    useChatOnScreen,
    useColleagueQuestions,
} from './store';

/** Runs load now, on every (re)connection and after what may change it. */
function useFresh(load: () => void) {
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const soon = useCallback(() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(load, 200);
    }, [load]);
    useEffect(() => () => clearTimeout(timer.current), []);
    const connected = useRealtimeState() === 'connected';
    useEffect(() => soon(), [connected, soon]);
    useRealtimeEvents((_, e) => {
        if (e.type === RESYNCED || changesColleagueQuestions(e)) soon();
    });
}

const reload = () => void reloadColleagueQuestions();

/**
 * Colleagues' questions on every page of the panel: a badge on Ora's icon and
 * a small button. The card opens when the member presses it, never by itself;
 * a chat that is open shows the cards inside.
 */
export function ColleagueQuestions() {
    const t = useT();
    const { list, chats } = useColleagueQuestions();
    const [open, setOpen] = useState(false);
    const cardRef = useRef<HTMLElement>(null);
    const close = useCallback(() => setOpen(false), []);
    useWritingBeside(cardRef, close);
    useFresh(reload);
    const waiting = forMe(list);
    const count = waiting.length;
    const news = unread(list).length > 0;
    useEffect(() => tellOra({ colleagues: count, news }), [count, news]);
    useEffect(() => () => tellOra({ colleagues: 0, news: false }), []);
    const first = waiting[0];
    // Closed once all are answered: the next question does not open by itself.
    if (open && !first) setOpen(false);
    if (!first || chats > 0) return null;
    if (!open)
        return (
            <button
                type="button"
                data-testid="colleague-questions-pill"
                onClick={() => setOpen(true)}
                className="fixed top-[calc(50%+3.5rem)] right-0 z-30 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-l-full border border-r-0 bg-popover py-2 pr-3 pl-3 text-sm font-medium text-popover-foreground shadow-lg"
            >
                <OraLive state="question" />
                <span className="truncate">
                    {count > 1
                        ? t('colleagueQuestions.count', { count })
                        : t('colleagueQuestions.asks', {
                              name: first.asker.name,
                          })}
                </span>
            </button>
        );
    return (
        <section
            ref={cardRef}
            aria-label={t('colleagueQuestions.title')}
            data-testid="colleague-questions"
            className="fixed right-4 bottom-4 z-30 flex max-h-[calc(100dvh-6rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl"
        >
            <header className="flex items-center gap-2 border-b px-3 py-2">
                <OraLive state="question" />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {t('colleagueQuestions.title')}
                    {count > 1 && ` · ${count}`}
                </h2>
                <Button
                    size="icon"
                    variant="ghost"
                    className="size-7"
                    aria-label={t('colleagueQuestions.minimize')}
                    onClick={() => setOpen(false)}
                >
                    <Minus />
                </Button>
            </header>
            <div className="space-y-2 overflow-y-auto p-2">
                {waiting.map((q) => (
                    <QuestionForMe key={q.id} q={q} />
                ))}
            </div>
        </section>
    );
}

/** What colleagues ask the member, above the chat with Ora. */
export function QuestionsInChat() {
    const t = useT();
    const { list } = useColleagueQuestions();
    useChatOnScreen();
    const waiting = forMe(list);
    if (waiting.length === 0) return null;
    return (
        <section
            aria-label={t('colleagueQuestions.title')}
            className="max-h-[45%] shrink-0 space-y-2 overflow-y-auto border-b bg-muted/30 p-3"
            data-testid="colleague-questions"
        >
            {waiting.map((q) => (
                <QuestionForMe key={q.id} q={q} />
            ))}
        </section>
    );
}

/** The member's own questions in a chat, by the message they follow. */
export function useQuestionsOfChat(
    thread: string | null,
    messages: readonly { id: string; created_at: string }[],
    running: boolean,
) {
    const [mine, setMine] = useState<{
        thread: string | null;
        list: ColleagueQuestion[];
    }>({ thread: null, list: [] });
    const current: RefObject<string | null> = useRef(thread);
    useEffect(() => {
        current.current = thread;
    }, [thread]);
    const load = useCallback(() => {
        if (!thread) return;
        fetch(`/bff/colleague-questions?thread=${encodeURIComponent(thread)}`, {
            cache: 'no-store',
        })
            .then((r) => r.json() as Promise<{ data?: ColleagueQuestion[] }>)
            .then(({ data }) => {
                if (!Array.isArray(data) || current.current !== thread) return;
                setMine({ thread, list: data });
                // They stand on the screen now.
                if (
                    unread(data).length > 0 &&
                    document.visibilityState === 'visible'
                )
                    void seenColleagueQuestionsAction(thread).then(reload);
            })
            .catch(() => {});
    }, [thread]);
    useFresh(load);
    // An approved question is sent during a run.
    useEffect(() => {
        if (!running) load();
    }, [running, load]);
    const byMessage = useMemo(
        () => afterMessages(mine.thread === thread ? mine.list : [], messages),
        [mine, thread, messages],
    );
    return (message: string) =>
        byMessage
            .get(message)
            ?.map((q) => <MyQuestion key={q.id} q={q} reload={load} />);
}
