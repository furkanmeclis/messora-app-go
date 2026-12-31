import { usePathname } from 'expo-router';
import { MessageSquareHeart } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetRow,
    SheetSection,
    SheetText,
    systemType,
    useToast,
} from '@/ui/kit';
import { anySheetOpen } from '@/ui/kit/open-sheets';

import {
    useAllowListing,
    useClaimInvitation,
    useFeedbackState,
    useLater,
    useOpenForm,
    useSubmitAnswers,
} from './api';
import { FrequencyField } from './frequency';
import {
    calm,
    knownModule,
    missingScores,
    moduleName,
    quiet,
    toRequest,
    type Form,
    type State,
} from './logic';
import { emptyDraft, Listing, Survey, type Draft } from './survey';
import { useModuleUsage } from './usage';

/** A screen settles before an invitation is thought of. */
const FIRST_LOOK_MS = 20_000;
const LOOK_MS = 5_000;
/** The tab bar the card stays above. */
const TAB_BAR = 64;

const openers = new Set<() => void>();
/** Opens the forms (the support screen). */
export const openFeedbackForms = () => openers.forEach((o) => o());

/**
 * The feedback engine in the signed-in shell: counts module use, shows an
 * invitation in a quiet moment and the form as a sheet. What was written
 * stays while the sheet is closed and from screen to screen.
 */
export function FeedbackEngine() {
    const t = useT();
    const toast = useToast();
    const path = usePathname();
    const state = useFeedbackState().data;
    const on = Boolean(state?.enabled);
    useModuleUsage(on);
    const { mutateAsync: claim } = useClaimInvitation();
    const later = useLater();
    const submit = useSubmitAnswers();
    const allow = useAllowListing();
    const [view, setView] = useState<'closed' | 'card' | 'sheet'>('closed');
    const [form, setForm] = useState<Form | null>(null);
    const [invited, setInvited] = useState(false);
    const [draft, setDraft] = useState<Draft>(emptyDraft);
    const [missing, setMissing] = useState<number[]>([]);

    useEffect(() => {
        const open = () => setView('sheet');
        openers.add(open);
        return () => void openers.delete(open);
    }, []);

    // Taking the invitation is what counts it, so it is taken only when it
    // can be shown.
    const where = useRef(path);
    useEffect(() => {
        where.current = path;
    }, [path]);
    const due = Boolean(on && state?.invitation_due && view === 'closed');
    useEffect(() => {
        if (!due) return;
        let typed = 0;
        let asking = false;
        const from = Date.now() + FIRST_LOOK_MS;
        const sub = Keyboard.addListener('keyboardDidHide', () => {
            typed = Date.now();
        });
        const timer = setInterval(() => {
            if (
                asking ||
                Date.now() < from ||
                !quiet({
                    path: where.current,
                    active: AppState.currentState === 'active',
                    keyboard: Keyboard.isVisible(),
                    sheet: anySheetOpen(),
                    sinceTypedMs: Date.now() - typed,
                })
            )
                return;
            asking = true;
            claim()
                .then((f) => {
                    if (!f) return;
                    setForm(f);
                    setInvited(true);
                    setDraft(emptyDraft());
                    setMissing([]);
                    setView('card');
                })
                .catch(() => undefined);
        }, LOOK_MS);
        return () => {
            clearInterval(timer);
            sub.remove();
        };
    }, [due, claim]);

    if (!state || !on) return null;
    const start = (f: Form | null) => {
        setForm(f);
        setInvited(false);
        setDraft(emptyDraft());
        setMissing([]);
    };
    const sent = () => {
        start(null);
        setView('closed');
        toast.show(t('feedback.panel.thanks'), 'success');
    };
    const send = () => {
        if (!form) return;
        if (form.listing) {
            allow.mutate(
                {
                    version: form.listing.version,
                    logo: draft.logo,
                    ...(draft.text.trim() ? { text: draft.text.trim() } : {}),
                },
                { onSuccess: sent },
            );
            return;
        }
        const without = missingScores(form, draft.parts);
        setMissing(without);
        if (without.length) return;
        submit.mutate(
            toRequest(
                form,
                draft.parts,
                invited,
                draft.files.map((f) => f.id),
            ),
            { onSuccess: sent },
        );
    };
    const error = submit.error ?? allow.error;
    const about = form?.parts.length === 1 ? form.parts[0]?.module : null;
    return (
        <>
            {view === 'card' && form && calm(path) ? (
                <Invitation
                    form={form}
                    onAnswer={() => setView('sheet')}
                    onLater={() => {
                        start(null);
                        setView('closed');
                        later.mutate();
                    }}
                />
            ) : null}
            <NativeSheet
                testID="feedback-forms"
                visible={view === 'sheet'}
                onClose={() => setView('closed')}
                onBack={form && !invited ? () => start(null) : undefined}
                title={about ? moduleName(t, about) : t('feedback.panel.title')}
                size="full"
                error={error ? errorMessage(t, error) : null}
                footer={
                    form ? (
                        <SheetButton
                            testID="feedback-forms-send"
                            label={
                                form.listing
                                    ? t('feedback.listing.allow')
                                    : t('feedback.panel.send')
                            }
                            loading={submit.isPending || allow.isPending}
                            disabled={Boolean(form.listing) && !draft.consent}
                            onPress={send}
                        />
                    ) : null
                }
            >
                {!form ? (
                    <Chooser state={state} onForm={start} />
                ) : form.listing ? (
                    <Listing
                        listing={form.listing}
                        draft={draft}
                        onDraft={setDraft}
                    />
                ) : (
                    <Survey
                        form={form}
                        draft={draft}
                        onDraft={setDraft}
                        missing={missing}
                        maxFiles={state.attachments.max_files}
                    />
                )}
                <FrequencyField value={state.frequency} />
            </NativeSheet>
        </>
    );
}

/** The small card that asks first; the form never opens by itself. */
function Invitation({
    form,
    onAnswer,
    onLater,
}: {
    form: Form;
    onAnswer: () => void;
    onLater: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const insets = useSafeAreaInsets();
    const module = form.parts[0]?.module;
    return (
        <View
            pointerEvents="box-none"
            style={{
                position: 'absolute',
                left: spacing.lg,
                right: spacing.lg,
                bottom: insets.bottom + TAB_BAR,
                alignItems: 'center',
            }}
        >
            <View
                testID="feedback-invite"
                accessibilityLiveRegion="polite"
                style={{
                    width: '100%',
                    maxWidth: 420,
                    padding: spacing.lg,
                    gap: spacing.md,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
                }}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        gap: spacing.md,
                        alignItems: 'center',
                    }}
                >
                    <MessageSquareHeart color={colors.primary} size={26} />
                    <View style={{ flex: 1, gap: 2 }}>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.headline,
                                { color: colors.text },
                            ]}
                        >
                            {t('feedback.invite.title')}
                        </Text>
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.subhead,
                                { color: colors.textMuted },
                            ]}
                        >
                            {t(`feedback.invite.${form.kind}`, {
                                module: module ? moduleName(t, module) : '',
                            })}
                        </Text>
                    </View>
                </View>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <SheetButton
                        plain
                        testID="feedback-later"
                        label={t('feedback.invite.later')}
                        onPress={onLater}
                        style={{ flex: 1 }}
                    />
                    <SheetButton
                        testID="feedback-answer"
                        label={t('feedback.invite.answer')}
                        onPress={onAnswer}
                        style={{ flex: 1 }}
                    />
                </View>
            </View>
        </View>
    );
}

/** What to give feedback on, when the person opens the sheet. */
function Chooser({
    state,
    onForm,
}: {
    state: State;
    onForm: (f: Form) => void;
}) {
    const t = useT();
    const open = useOpenForm();
    const pick = (q: Parameters<typeof open.mutate>[0]) =>
        open.mutate(q, { onSuccess: onForm });
    const whole = (['general', 'listing'] as const).filter((k) =>
        state.forms.includes(k),
    );
    return (
        <>
            <SheetText>{t('feedback.panel.choose')}</SheetText>
            {open.isError ? (
                <SheetText kind="note">{errorMessage(t, open.error)}</SheetText>
            ) : null}
            <SheetSection>
                {whole.map((kind) => (
                    <SheetRow
                        key={kind}
                        testID={`feedback-pick-${kind}`}
                        title={t(`feedback.panel.${kind}`)}
                        chevron
                        disabled={open.isPending}
                        onPress={() => pick({ kind })}
                    />
                ))}
            </SheetSection>
            {state.forms.includes('module') ? (
                <SheetSection title={t('feedback.panel.module')}>
                    {state.modules.filter(knownModule).map((module) => (
                        <SheetRow
                            key={module}
                            testID={`feedback-pick-${module}`}
                            title={moduleName(t, module)}
                            chevron
                            disabled={open.isPending}
                            onPress={() => pick({ kind: 'module', module })}
                        />
                    ))}
                </SheetSection>
            ) : null}
        </>
    );
}
