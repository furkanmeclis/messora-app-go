import { Stack } from 'expo-router';
import {
    Box,
    Clock,
    Globe,
    Hash,
    ListFilter,
    ScrollText,
    UserRound,
    UserSearch,
    X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Cell,
    ChipBar,
    ContextMenu,
    FilterChip,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    SheetInfo,
    SheetRow,
    SheetSection,
    searchBarOptions,
    systemType,
    type MenuItem,
    hasLargeTitle,
} from '@/ui/kit';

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
 * filtered by action (the header's search field) and person (chips); a
 * tap opens the entry's details, a long press filters by it.
 */
export function AuditScreen() {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [filter, setFilter] = useState<AuditFilter>({});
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
    const filterAction = (action: string) => {
        setFilter((f) => ({ ...f, action }));
    };
    const clearAction = () => {
        setFilter((f) => ({ ...f, action: undefined }));
    };

    const header = (
        <View style={{ gap: spacing.xs, paddingTop: spacing.xs }}>
            <OfflineBanner />
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    {
                        color: colors.textMuted,
                        paddingHorizontal: spacing.lg,
                    },
                ]}
            >
                {t('audit.description')}
            </Text>
            {filter.action || actors.length > 0 ? (
                <ChipBar label={t('audit.everyone')}>
                    {filter.action ? (
                        <FilterChip
                            testID="audit-clear-action"
                            label={t('audit.filteredBy', {
                                action: filter.action,
                            })}
                            selected
                            onPress={clearAction}
                            trailing={
                                <X color={colors.onPrimarySoft} size={14} />
                            }
                        />
                    ) : null}
                    <FilterChip
                        label={t('audit.everyone')}
                        selected={!filter.actorId}
                        onPress={() =>
                            setFilter((f) => ({ ...f, actorId: undefined }))
                        }
                    />
                    {actors.map((a) => (
                        <FilterChip
                            key={a.id}
                            testID={`audit-actor-${a.id}`}
                            label={a.name}
                            selected={filter.actorId === a.id}
                            onPress={() =>
                                setFilter((f) => ({ ...f, actorId: a.id }))
                            }
                        />
                    ))}
                </ChipBar>
            ) : null}
        </View>
    );

    return (
        <View testID="audit-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('audit.title'),
                    headerLargeTitle: hasLargeTitle(t('audit.title')),
                    headerSearchBarOptions: {
                        ...searchBarOptions({
                            placeholder: t('audit.actionPlaceholder'),
                            onChange: (text) => {
                                if (!text) clearAction();
                            },
                            onCancel: clearAction,
                        }),
                        onSearchButtonPress: (e: {
                            nativeEvent: { text: string };
                        }) => filterAction(e.nativeEvent.text.trim()),
                    },
                }}
            />
            <NativeList
                testID="audit-list"
                query={logs}
                data={items}
                keyExtractor={(l) => l.id}
                header={header}
                empty={{ icon: ScrollText, title: t('audit.empty') }}
                renderItem={({ item: l }) => {
                    const menu: MenuItem[] = [
                        {
                            id: 'action',
                            title: t('audit.filterBy'),
                            icon: 'line.3.horizontal.decrease.circle',
                        },
                        {
                            id: 'actor',
                            title: t('audit.filterActor'),
                            icon: 'person.crop.circle',
                            hidden: !(l.actor.id && l.actor.type === 'user'),
                        },
                    ];
                    return (
                        <ContextMenu
                            items={menu}
                            title={l.action}
                            onSelect={(id) => {
                                if (id === 'action') filterAction(l.action);
                                else if (l.actor.id)
                                    setFilter((f) => ({
                                        ...f,
                                        actorId: l.actor.id!,
                                    }));
                            }}
                        >
                            {({ onLongPress }) => (
                                <Cell
                                    testID={`audit-${l.id}`}
                                    title={l.action}
                                    subtitle={`${actorLabel(l.actor, words)} · ${formatWhen(l.occurred_at, intl)}`}
                                    onPress={() => setOpen(l)}
                                    onLongPress={onLongPress}
                                    accessibilityLabel={`${l.action}, ${actorLabel(l.actor, words)}, ${formatWhen(l.occurred_at, intl)}`}
                                />
                            )}
                        </ContextMenu>
                    );
                }}
            />
            <AuditSheet
                entry={open}
                words={words}
                onClose={() => setOpen(null)}
                onFilterAction={(action) => {
                    filterAction(action);
                    setOpen(null);
                }}
                onFilterActor={(actorId) => {
                    setFilter((f) => ({ ...f, actorId }));
                    setOpen(null);
                }}
            />
        </View>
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
    const lines = l ? changeLines(l.changes) : [];
    return (
        <NativeSheet
            testID="audit-sheet"
            visible={l !== null}
            onClose={onClose}
            title={t('audit.entry')}
            size="half"
        >
            {l ? (
                <>
                    <SheetSection>
                        <SheetInfo
                            icon={ScrollText}
                            label={t('audit.action')}
                            value={l.action}
                        />
                        <SheetInfo
                            icon={Clock}
                            label={t('audit.when')}
                            value={new Intl.DateTimeFormat(intl, {
                                dateStyle: 'medium',
                                timeStyle: 'medium',
                            }).format(new Date(l.occurred_at))}
                        />
                        <SheetInfo
                            icon={UserRound}
                            label={t('audit.who')}
                            value={actorLabel(l.actor, words)}
                        />
                        {l.entity_type ? (
                            <SheetInfo
                                icon={Box}
                                label={t('audit.entity')}
                                value={`${l.entity_type}${l.entity_id ? ` · ${l.entity_id}` : ''}`}
                            />
                        ) : null}
                        {l.ip ? (
                            <SheetInfo
                                icon={Globe}
                                label={t('audit.ip')}
                                value={l.ip}
                                mono
                            />
                        ) : null}
                        {l.request_id ? (
                            <SheetInfo
                                icon={Hash}
                                label={t('audit.request')}
                                value={l.request_id}
                                mono
                            />
                        ) : null}
                    </SheetSection>
                    <SheetSection title={t('audit.changes')} padded>
                        {lines.length ? <Changes lines={lines} /> : null}
                    </SheetSection>
                    <SheetSection>
                        <SheetRow
                            testID="audit-filter-action"
                            icon={ListFilter}
                            title={t('audit.filterBy')}
                            onPress={() => onFilterAction(l.action)}
                        />
                        {l.actor.id && l.actor.type === 'user' ? (
                            <SheetRow
                                icon={UserSearch}
                                title={t('audit.filterActor')}
                                onPress={() => onFilterActor(l.actor.id!)}
                            />
                        ) : null}
                    </SheetSection>
                </>
            ) : null}
        </NativeSheet>
    );
}

function Changes({ lines }: { lines: string[] }) {
    const { colors } = useTheme();
    return (
        <View style={{ gap: 6 }}>
            {lines.map((line, i) => (
                <Text
                    key={i}
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        {
                            color: colors.text,
                            fontFamily:
                                Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                        },
                    ]}
                >
                    {line}
                </Text>
            ))}
        </View>
    );
}
