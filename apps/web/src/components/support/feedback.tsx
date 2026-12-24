'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { Camera, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import {
    sendFeedbackAction,
    supportOptionsAction,
} from '@/app/(panel)/support/actions';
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
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { RATING_EMOJI, readClientContext } from '@/lib/support';
import { cn } from '@/lib/utils';
import {
    AttachmentPicker,
    grabFrame,
    openCapture,
    screenshotName,
    useUploads,
    type Limits,
    type Pending,
} from './attachments';

const OPEN_EVENT = 'messora:feedback-open';
const MAX_FILES = 3;

/** Opens the feedback form (the help menu). */
export function openFeedback() {
    window.dispatchEvent(new Event(OPEN_EVENT));
}

/** Two painted frames and a little more, for the shared picture to follow. */
async function settled() {
    await new Promise<void>((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
    );
    await new Promise((r) => setTimeout(r, 250));
}

const stop = (s: MediaStream | null) =>
    s?.getTracks().forEach((track) => track.stop());

/**
 * Quick feedback: emoji scale, text and screenshots. It lives in the
 * panel's layout, so the text stays while the person moves around. For a
 * screenshot the form gives way to a small bar: go to any page, capture,
 * come back. The browser asks once what to share; the bar hides itself
 * from the picture.
 */
export function Feedback() {
    const t = useT();
    const [view, setView] = useState<'closed' | 'form' | 'capture'>('closed');
    const [rating, setRating] = useState(0);
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<Pending[]>([]);
    const [limits, setLimits] = useState<Limits | null>(null);
    const [pending, start] = useTransition();
    const [shooting, setShooting] = useState(false);
    const [hidden, setHidden] = useState(false);
    const stream = useRef<MediaStream | null>(null);
    const uploads = useUploads({
        uploadUrl: '/bff/support-upload',
        limits,
        value: files,
        onChange: setFiles,
        max: MAX_FILES,
    });

    useEffect(() => {
        const open = () => setView('form');
        window.addEventListener(OPEN_EVENT, open);
        return () => {
            window.removeEventListener(OPEN_EVENT, open);
            stop(stream.current);
        };
    }, []);
    useEffect(() => {
        if (view === 'closed' || limits) return;
        void supportOptionsAction().then(
            (r) => r.ok && setLimits(r.data.attachments),
        );
    }, [view, limits]);

    const close = useCallback(() => {
        // Closed, not sent: the text stays for the next time.
        stop(stream.current);
        stream.current = null;
        setView('closed');
    }, []);
    const reset = () => {
        files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
        setRating(0);
        setMessage('');
        setFiles([]);
    };
    const submit = () =>
        start(async () => {
            const r = await sendFeedbackAction({
                rating,
                message: message.trim() || undefined,
                context: readClientContext(window),
                attachment_ids: files.map((f) => f.id),
            });
            if (notify(r)) {
                reset();
                close();
            }
        });

    const capture = async () => {
        setShooting(true);
        try {
            if (!stream.current?.active) stream.current = await openCapture();
            setHidden(true);
            await settled();
            const blob = await grabFrame(stream.current);
            setHidden(false);
            await uploads.upload([{ blob, name: screenshotName() }]);
        } catch {
            toast.error(t('support.form.captureFailed'));
        } finally {
            setHidden(false);
            setShooting(false);
        }
    };

    // Dialogs of the page close on a press outside them and take the focus
    // back; the bar must leave them open, they may be what is captured.
    const keep = (e: React.SyntheticEvent) => e.stopPropagation();

    return (
        <>
            <Dialog open={view === 'form'} onOpenChange={(o) => !o && close()}>
                <DialogContent data-testid="feedback-dialog">
                    <DialogHeader>
                        <DialogTitle>{t('support.feedback.title')}</DialogTitle>
                        <DialogDescription>
                            {t('support.feedback.description')}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4">
                        <div
                            className="flex justify-between gap-2"
                            role="radiogroup"
                            aria-label={t('support.feedback.pickRating')}
                        >
                            {RATING_EMOJI.map((e, i) => {
                                const v = i + 1;
                                const label = t(
                                    `support.feedback.scale.${v}` as MessageKey,
                                );
                                return (
                                    <button
                                        key={v}
                                        type="button"
                                        role="radio"
                                        aria-checked={rating === v}
                                        aria-label={label}
                                        data-testid={`feedback-rating-${v}`}
                                        onClick={() => setRating(v)}
                                        className={cn(
                                            'grid flex-1 justify-items-center gap-1 rounded-xl border p-2 text-xs transition',
                                            rating === v
                                                ? 'border-primary bg-primary/10 ring-2 ring-primary/30'
                                                : 'text-muted-foreground hover:bg-muted',
                                        )}
                                    >
                                        <span className="text-2xl" aria-hidden>
                                            {e}
                                        </span>
                                        <span className="hidden sm:block">
                                            {label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <Textarea
                            value={message}
                            maxLength={5000}
                            rows={4}
                            placeholder={t(
                                'support.feedback.messagePlaceholder',
                            )}
                            aria-label={t('support.feedback.message')}
                            onChange={(e) => setMessage(e.target.value)}
                            data-testid="feedback-message"
                        />
                        {limits && (
                            <AttachmentPicker
                                uploadUrl="/bff/support-upload"
                                limits={limits}
                                value={files}
                                onChange={setFiles}
                                max={MAX_FILES}
                                onScreenshot={() => setView('capture')}
                                keepPreviews
                                screenshotLabel={t(
                                    'support.feedback.screenshot',
                                )}
                            />
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            onClick={submit}
                            disabled={pending || rating === 0}
                            data-testid="feedback-submit"
                        >
                            {pending && <Spinner />}
                            {t('support.feedback.submit')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {view === 'capture' && (
                <div
                    role="region"
                    aria-label={t('support.feedback.title')}
                    data-testid="feedback-bar"
                    onPointerDown={keep}
                    onFocus={keep}
                    className={cn(
                        'pointer-events-auto fixed inset-x-2 bottom-3 z-[60] mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-2xl border bg-popover p-2 pl-4 text-popover-foreground shadow-lg',
                        hidden && 'invisible',
                    )}
                >
                    <div className="min-w-48 flex-1">
                        <p className="text-sm font-medium">
                            {t('support.feedback.captureTitle')}
                        </p>
                        <p
                            className="text-xs text-muted-foreground"
                            role="status"
                        >
                            {files.length > 0
                                ? t('support.feedback.captured', {
                                      count: files.length,
                                  })
                                : t('support.feedback.captureHint')}
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        onClick={() => setView('form')}
                        data-testid="feedback-back"
                    >
                        <Undo2 />
                        {t('support.feedback.back')}
                    </Button>
                    <Button
                        disabled={
                            shooting || !limits || files.length >= uploads.limit
                        }
                        onClick={() => void capture()}
                        data-testid="feedback-capture"
                    >
                        {shooting ? <Spinner /> : <Camera />}
                        {t('support.feedback.capture')}
                    </Button>
                </div>
            )}
        </>
    );
}
