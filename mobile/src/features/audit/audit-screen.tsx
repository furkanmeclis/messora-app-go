import { ScrollText } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    View,
} from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Button,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    ListRow,
    LoadingState,
    OfflineBanner,
    Screen,
    Sheet,
    Text,
    TextField,
} from '@/ui';

import {
    actorLabel,
    actorsOf,
    changeLines,
    useAuditLogs,
    type AuditFilter,
    type AuditLog,
} from './api';

/**
 * The workspace's audit log (audit.read): newest first, page by page,
 * filtered by action and person; a tap opens the entry's details.
 */
export function AuditScreen() {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [filter, setFilter] = useState<AuditFilter>({});
    const [actionText, setActionText] = useState('');
    const [open, setOpen] = useState<AuditLog | null>(null);
    const logs = useAuditLogs(filter);
    const items = useMemo(
        () => logs.data?.pages.flatMap((p) => p.data) ?? [],
        [logs.data],
    );
    // Actors stay listed once seen, so the chip of a filtered person remains.
    const [knownActors, setKnownActors] = useState<
        { id: string; name: string }[]
    >([]);
    const actors = useMemo(() => {
        const merged = [...knownActors];
        for (const a of actorsOf(items))
            if (!merged.some((m) => m.id === a.id)) merged.push(a);
        return merged;
    }, [items, knownActors]);
    if (actors.length !== knownActors.length) setKnownActors(actors);

    const words = {
        system: t('audit.system'),
        unknown: t('audit.unknown'),
        apiKey: t('audit.apiKey'),
        assistant: t('audit.assistant'),
    };

    const header = (
        <View style={{ gap: spacing.sm, paddingTop: spacing.sm }}>
            <Text
                variant="caption"
                color="textMuted"
                style={{ paddingHorizontal: spacing.lg }}
            >
                {t('audit.description')}
            </Text>
            <View style={{ paddingHorizontal: spacing.lg }}>
                <TextField
                    testID="audit-action"
                    label={t('audit.actionFilter')}
                    placeholder={t('audit.actionPlaceholder')}
                    value={actionText}
                    onChangeText={setActionText}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    onSubmitEditing={() =>
                        setFilter((f) => ({ ...f, action: actionText.trim() }))
                    }
                />
            </View>
            {filter.action ? (
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <Badge
                        tone="primary"
                        label={t('audit.filteredBy', { action: filter.action })}
                    />
                    <Button
                        variant="ghost"
                        label={t('audit.clearFilter')}
                        onPress={() => {
                            setActionText('');
                            setFilter((f) => ({ ...f, action: undefined }));
                        }}
                    />
                </View>
            ) : null}
            {actors.length > 0 ? (
                <ChipRow>
                    <Chip
                        label={t('audit.everyone')}
                        selected={!filter.actorId}
                        onPress={() =>
                            setFilter((f) => ({ ...f, actorId: undefined }))
                        }
                    />
                    {actors.map((a) => (
                        <Chip
                            key={a.id}
                            testID={`audit-actor-${a.id}`}
                            label={a.name}
                            selected={filter.actorId === a.id}
                            onPress={() =>
                                setFilter((f) => ({ ...f, actorId: a.id }))
                            }
                        />
                    ))}
                </ChipRow>
            ) : null}
        </View>
    );

    let content;
    if (logs.isPending) content = <LoadingState />;
    else if (logs.isError && items.length === 0)
        content = (
            <ErrorState
                body={errorMessage(t, logs.error)}
                onRetry={() => void logs.refetch()}
            />
        );
    else
        content = (
            <FlatList
                testID="audit-list"
                data={items}
                keyExtractor={(l) => l.id}
                ListHeaderComponent={header}
                ListEmptyComponent={
                    <EmptyState icon={ScrollText} title={t('audit.empty')} />
                }
                renderItem={({ item: l }) => (
                    <ListRow
                        testID={`audit-${l.id}`}
                        title={l.action}
                        subtitle={`${actorLabel(l.actor, words)} · ${formatWhen(l.occurred_at, intl)}`}
                        chevron
                        onPress={() => setOpen(l)}
                    />
                )}
                onEndReachedThreshold={0.5}
                onEndReached={() => {
                    if (logs.hasNextPage && !logs.isFetchingNextPage)
                        void logs.fetchNextPage();
                }}
                ListFooterComponent={
                    logs.isFetchingNextPage ? (
                        <ActivityIndicator style={{ margin: spacing.lg }} />
                    ) : undefined
                }
                refreshControl={
                    <RefreshControl
                        refreshing={
                            logs.isRefetching && !logs.isFetchingNextPage
                        }
                        onRefresh={() => void logs.refetch()}
                        tintColor={colors.primary}
                    />
                }
                contentContainerStyle={{ paddingBottom: spacing.xxl }}
            />
        );

    return (
        <Screen testID="audit-screen" title={t('audit.title')} scroll={false}>
            <OfflineBanner />
            {content}
            <AuditSheet
                entry={open}
                words={words}
                onClose={() => setOpen(null)}
                onFilterAction={(action) => {
                    setActionText(action);
                    setFilter((f) => ({ ...f, action }));
                    setOpen(null);
                }}
                onFilterActor={(actorId) => {
                    setFilter((f) => ({ ...f, actorId }));
                    setOpen(null);
                }}
            />
        </Screen>
    );
}

function AuditSheet({
    entry: l,
    words,
    onClose,
    onFilterAction,
    onFilterActor,
}: {
    entry: AuditLog | null;
    words: Parameters<typeof actorLabel>[1];
    onClose: () => void;
    onFilterAction: (action: string) => void;
    onFilterActor: (actorId: string) => void;
}) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const lines = l ? changeLines(l.changes) : [];
    return (
        <Sheet visible={l !== null} onClose={onClose} title={l?.action}>
            {l ? (
                <View testID="audit-sheet" style={{ gap: spacing.md }}>
                    <Fact
                        label={t('audit.when')}
                        value={new Intl.DateTimeFormat(intl, {
                            dateStyle: 'medium',
                            timeStyle: 'medium',
                        }).format(new Date(l.occurred_at))}
                    />
                    <Fact
                        label={t('audit.who')}
                        value={actorLabel(l.actor, words)}
                    />
                    {l.entity_type ? (
                        <Fact
                            label={t('audit.entity')}
                            value={`${l.entity_type}${l.entity_id ? ` · ${l.entity_id}` : ''}`}
                        />
                    ) : null}
                    {l.ip ? <Fact label={t('audit.ip')} value={l.ip} /> : null}
                    {l.request_id ? (
                        <Fact label={t('audit.request')} value={l.request_id} />
                    ) : null}
                    <Text variant="label">{t('audit.changes')}</Text>
                    {lines.length === 0 ? (
                        <Text color="textMuted">{t('audit.noChanges')}</Text>
                    ) : (
                        lines.map((line, i) => (
                            <Text key={i} variant="caption" selectable>
                                {line}
                            </Text>
                        ))
                    )}
                    <Button
                        variant="secondary"
                        label={t('audit.filterBy')}
                        onPress={() => onFilterAction(l.action)}
                    />
                    {l.actor.id && l.actor.type === 'user' ? (
                        <Button
                            variant="ghost"
                            label={t('audit.filterActor')}
                            onPress={() => onFilterActor(l.actor.id!)}
                        />
                    ) : null}
                </View>
            ) : null}
        </Sheet>
    );
}

function Fact({ label, value }: { label: string; value: string }) {
    const { spacing } = useTheme();
    return (
        <View accessible style={{ flexDirection: 'row', gap: spacing.md }}>
            <Text color="textMuted" style={{ width: 100 }}>
                {label}
            </Text>
            <Text style={{ flex: 1 }} selectable>
                {value}
            </Text>
        </View>
    );
}
