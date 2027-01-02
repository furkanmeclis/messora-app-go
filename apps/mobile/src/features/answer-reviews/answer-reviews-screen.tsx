import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
    ClipboardCheck,
    Download,
    EyeOff,
    Flag,
    Lock,
    MessagesSquare,
    Settings2,
    Shapes,
    ShieldCheck,
    UserRoundCheck,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Share, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import type { Hue } from '@/design/color';
import { useTheme } from '@/design/theme';
import { IconNote } from '@/features/assistant/ask-parts';
import { HueBox } from '@/features/assistant/parts';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Avatar,
    ChipBar,
    FilterChip,
    GroupBox,
    NativeList,
    Notice,
    Pill,
    ScrollBody,
    SheetButton,
    SheetRow,
    SheetText,
    StateView,
    hasLargeTitle,
    useToast,
} from '@/ui/kit';

import { AboutReviews, ReviewSwitches } from './about';
import {
    useMyData,
    useMyReviews,
    useObjections,
    useReviewState,
    useReviewTopics,
    useSeen,
} from './api';
import {
    viewsOf,
    type ReviewState,
    type ReviewTopic,
    type View as Shown,
} from './logic';
import { topicLook } from './look';
import { ReviewCard } from './review-card';

const VIEW_LOOK: Record<Shown, { icon: LucideIcon; hue: Hue }> = {
    mine: { icon: UserRoundCheck, hue: 'indigo' },
    topics: { icon: Shapes, hue: 'violet' },
    objections: { icon: Flag, hue: 'orange' },
    settings: { icon: Settings2, hue: 'teal' },
};

/**
 * The reviews of the team's answers (docs/ANSWER_REVIEWS.md): the member's
 * own, and for who decides the topics and the objections. No figures about
 * people anywhere.
 */
export function AnswerReviewsScreen() {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const state = useReviewState();
    const s = state.data;
    const views = viewsOf(s);
    const wanted = useLocalSearchParams<{ view?: string }>().view;
    // Until somebody chooses: what the link asks for; without anything to
    // read, what it is about.
    const [chosen, setChosen] = useState<Shown | null>(null);
    const view =
        chosen ??
        views.find((v) => v === wanted) ??
        (s && !s.enabled && s.reviews === 0 ? 'settings' : 'mine');

    const header = s ? (
        <View style={{ gap: spacing.sm, paddingTop: spacing.sm }}>
            <View style={{ paddingHorizontal: spacing.lg }}>
                <IconNote icon={ShieldCheck}>
                    {t(
                        s.enabled
                            ? 'answerReviews.description'
                            : s.reviews > 0
                              ? 'answerReviews.offKept'
                              : 'answerReviews.off',
                    )}
                </IconNote>
            </View>
            <ChipBar label={t('answerReviews.view.label')}>
                {views.map((v) => (
                    <FilterChip
                        key={v}
                        testID={`answer-reviews-${v}`}
                        icon={VIEW_LOOK[v].icon}
                        hue={VIEW_LOOK[v].hue}
                        count={
                            v === 'mine'
                                ? s.reviews
                                : v === 'objections'
                                  ? s.objections
                                  : undefined
                        }
                        label={t(`answerReviews.view.${v}`)}
                        selected={view === v}
                        onPress={() => setChosen(v)}
                    />
                ))}
            </ChipBar>
        </View>
    ) : null;

    return (
        <>
            <Stack.Screen
                options={{
                    title: t('answerReviews.title'),
                    headerLargeTitle: hasLargeTitle(t('answerReviews.title')),
                }}
            />
            {state.isPending ? (
                <StateView kind="loading" />
            ) : state.isError ? (
                <StateView
                    kind="error"
                    title={errorMessage(t, state.error)}
                    onRetry={() => void state.refetch()}
                />
            ) : !s || !header ? (
                <StateView
                    kind="empty"
                    icon={ClipboardCheck}
                    title={t('answerReviews.off')}
                />
            ) : view === 'mine' ? (
                <Mine header={header} hasAny={s.reviews > 0} />
            ) : view === 'topics' ? (
                <Topics header={header} on={s.managers} />
            ) : view === 'objections' ? (
                <Objections header={header} />
            ) : (
                <Settings header={header} state={s} />
            )}
        </>
    );
}

function Mine({
    header,
    hasAny,
}: {
    header: React.JSX.Element;
    hasAny: boolean;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const toast = useToast();
    const list = useMyReviews();
    const seen = useSeen();
    const data = useMyData();
    return (
        <NativeList
            testID="answer-reviews-list"
            query={list}
            data={list.data?.pages.flatMap((p) => p.data) ?? []}
            keyExtractor={(r) => r.id}
            separatorInset={null}
            header={
                <View>
                    {header}
                    {hasAny ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: spacing.sm,
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.sm,
                            }}
                        >
                            <View
                                style={{
                                    flexGrow: 1,
                                    flexBasis: 150,
                                    flexShrink: 1,
                                }}
                            >
                                <IconNote icon={Lock}>
                                    {t('answerReviews.mine.private')}
                                </IconNote>
                            </View>
                            <SheetButton
                                plain
                                fit
                                size="compact"
                                testID="answer-reviews-share"
                                icon={Download}
                                label={t('answerReviews.mine.copy')}
                                loading={data.isPending}
                                onPress={() =>
                                    data.mutate(undefined, {
                                        onSuccess: (message) =>
                                            void Share.share({ message }),
                                        onError: (err) =>
                                            toast.show(
                                                errorMessage(t, err),
                                                'error',
                                            ),
                                    })
                                }
                            />
                        </View>
                    ) : null}
                </View>
            }
            empty={{
                icon: ClipboardCheck,
                title: t('answerReviews.mine.empty'),
                body: t('answerReviews.mine.emptyHint'),
            }}
            renderItem={({ item }) => (
                <ReviewCard key={item.id} review={item} onShown={seen} />
            )}
        />
    );
}

function Objections({ header }: { header: React.JSX.Element }) {
    const { t } = useI18n();
    const list = useObjections();
    return (
        <NativeList
            testID="answer-reviews-list"
            query={list}
            data={list.data ?? []}
            keyExtractor={(r) => r.id}
            separatorInset={null}
            header={header}
            empty={{
                icon: ClipboardCheck,
                title: t('answerReviews.objections.empty'),
                body: t('answerReviews.objections.emptyHint'),
            }}
            renderItem={({ item }) => (
                <ReviewCard key={item.id} review={item} deciding />
            )}
        />
    );
}

function Topics({ header, on }: { header: React.JSX.Element; on: boolean }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const list = useReviewTopics();
    return (
        <NativeList
            testID="answer-reviews-list"
            query={list}
            data={on ? (list.data ?? []) : []}
            keyExtractor={(x) => `${x.topic}-${x.issue}`}
            separatorInset={null}
            header={
                <View>
                    {header}
                    {on ? (
                        <View
                            style={{
                                paddingHorizontal: spacing.lg,
                                paddingTop: spacing.sm,
                            }}
                        >
                            <Notice
                                icon={EyeOff}
                                title={t('answerReviews.topics.privacy')}
                            />
                        </View>
                    ) : null}
                </View>
            }
            empty={
                on
                    ? {
                          icon: ClipboardCheck,
                          title: t('answerReviews.topics.empty'),
                          body: t('answerReviews.topics.emptyHint'),
                      }
                    : {
                          icon: ClipboardCheck,
                          title: t('answerReviews.topics.off'),
                      }
            }
            renderItem={({ item }) => <TopicCard topic={item} />}
        />
    );
}

function TopicCard({ topic: x }: { topic: ReviewTopic }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const router = useRouter();
    const look = topicLook(x.topic);
    return (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>
            <GroupBox padded={false} testID="answer-review-topic">
                <View style={{ gap: spacing.sm, padding: spacing.md }}>
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.md,
                        }}
                    >
                        <HueBox icon={look.icon} hue={look.hue} size={42} />
                        <View style={{ flex: 1, gap: 1 }}>
                            <SheetText kind="heading">
                                {t(`answerReviews.topic.${x.topic}`)}
                            </SheetText>
                            <SheetText kind="note">
                                {t(`answerReviews.topics.${x.issue}`)}
                            </SheetText>
                        </View>
                    </View>
                    <View style={{ flexDirection: 'row' }}>
                        <Pill
                            icon={MessagesSquare}
                            tone="warning"
                            label={t('answerReviews.topics.count', {
                                count: x.conversations,
                            })}
                        />
                    </View>
                    <SheetText kind="note">
                        {t('answerReviews.topics.look')}
                    </SheetText>
                </View>
                {x.examples.map((e) => (
                    <SheetRow
                        key={e.conversation.id}
                        testID="answer-review-example"
                        leading={
                            <Avatar name={e.conversation.customer} size={38} />
                        }
                        title={e.conversation.customer}
                        subtitle={[e.reason, formatWhen(e.answered_at, intl)]
                            .filter(Boolean)
                            .join(' · ')}
                        chevron
                        onPress={() =>
                            router.push(`/inbox/${e.conversation.id}`)
                        }
                    />
                ))}
            </GroupBox>
        </View>
    );
}

function Settings({
    header,
    state: s,
}: {
    header: ReactNode;
    state: ReviewState;
}) {
    const { spacing } = useTheme();
    return (
        <ScrollBody padded={false}>
            {header}
            <View style={{ gap: spacing.lg, padding: spacing.lg }}>
                {s.can_change ? <ReviewSwitches state={s} /> : null}
                <AboutReviews state={s} />
            </View>
        </ScrollBody>
    );
}
