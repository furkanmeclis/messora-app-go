import { GitCompareArrows, Megaphone, Search, Tags } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useI18n } from '@/i18n/i18n';
import { DateTimeField, useTimeZone } from '@/ui/date';
import { toWall } from '@/ui/date/zoned';
import {
    FilterChip,
    NativeSheet,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
} from '@/ui/kit';

import { COMPARE_MAX, type Selection } from './compare';
import { useStartedCampaigns, wallToInstant } from './compare-api';
import { LabelPicker } from './labels';
import { useCampaignLabels } from './labels-api';

const two = (n: number) => String(n).padStart(2, '0');

/** What is compared: labels (and which of their campaigns) or campaigns. */
export function ChooseSheet({
    value,
    onClose,
    onDone,
}: {
    value: Selection;
    onClose: () => void;
    onDone: (s: Selection) => void;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const tz = useTimeZone();
    const [s, setS] = useState(value);
    const [page, setPage] = useState<'main' | 'within'>('main');
    const { labels } = useCampaignLabels();
    const set = (patch: Partial<Selection>) =>
        setS((old) => ({ ...old, ...patch }));
    const instant = (day: string) =>
        day
            ? (wallToInstant(`${day}T00:00`, tz.zone)?.toISOString() ?? null)
            : null;
    const day = (iso: string | null) => {
        if (!iso) return '';
        const w = toWall(new Date(iso), tz.zone);
        return `${w.year}-${two(w.month)}-${two(w.day)}`;
    };
    const within = labels.filter((l) => s.within.includes(l.id));
    return (
        <NativeSheet
            visible
            onClose={onClose}
            onBack={page === 'within' ? () => setPage('main') : undefined}
            icon={page === 'within' ? Tags : GitCompareArrows}
            title={
                page === 'within'
                    ? t('compare.chooseWithin')
                    : t('compare.kind')
            }
            size="full"
            testID="compare-choose-sheet"
            action={
                page === 'within'
                    ? undefined
                    : {
                          testID: 'compare-choose-done',
                          label: t('common.done'),
                          onPress: () => onDone(s),
                      }
            }
        >
            {page === 'within' ? (
                <LabelPicker
                    key="within"
                    value={s.within}
                    onChange={(ids) => set({ within: ids })}
                    allowNew={false}
                    max={COMPARE_MAX}
                    hidden={s.ids}
                />
            ) : (
                <>
                    <View
                        accessibilityLabel={t('compare.kind')}
                        style={{ flexDirection: 'row', gap: spacing.sm }}
                    >
                        {(['labels', 'campaigns'] as const).map((k) => (
                            <FilterChip
                                key={k}
                                testID={`compare-kind-${k}`}
                                icon={k === 'labels' ? Tags : Megaphone}
                                label={t(
                                    k === 'labels'
                                        ? 'compare.byLabels'
                                        : 'compare.byCampaigns',
                                )}
                                selected={s.kind === k}
                                onPress={() => {
                                    if (s.kind !== k)
                                        set({
                                            kind: k,
                                            ids: [],
                                            within: [],
                                            from: '',
                                            to: '',
                                        });
                                }}
                            />
                        ))}
                    </View>
                    <SheetText kind="note" testID="compare-chosen">
                        {t('compare.chosen', { count: s.ids.length })}
                    </SheetText>
                    {s.kind === 'labels' ? (
                        <>
                            <LabelPicker
                                key="labels"
                                value={s.ids}
                                onChange={(ids) =>
                                    set({
                                        ids,
                                        within: s.within.filter(
                                            (x) => !ids.includes(x),
                                        ),
                                    })
                                }
                                allowNew={false}
                                max={COMPARE_MAX}
                            />
                            <SheetSection>
                                <SheetRow
                                    testID="compare-within"
                                    icon={Tags}
                                    title={t('compare.chooseWithin')}
                                    subtitle={
                                        within.length
                                            ? within
                                                  .map((l) => l.name)
                                                  .join(', ')
                                            : t('compare.x.none')
                                    }
                                    chevron
                                    onPress={() => setPage('within')}
                                />
                            </SheetSection>
                            <DateTimeField
                                testID="compare-from"
                                label={t('compare.from')}
                                optional
                                dateOnly
                                value={instant(s.from)}
                                onChange={(iso) => set({ from: day(iso) })}
                            />
                            <DateTimeField
                                testID="compare-to"
                                label={t('compare.to')}
                                optional
                                dateOnly
                                min={
                                    s.from
                                        ? new Date(instant(s.from)!)
                                        : undefined
                                }
                                value={instant(s.to)}
                                onChange={(iso) => set({ to: day(iso) })}
                            />
                        </>
                    ) : (
                        <CampaignPicker
                            value={s.ids}
                            onChange={(ids) => set({ ids })}
                        />
                    )}
                </>
            )}
        </NativeSheet>
    );
}

function CampaignPicker({
    value,
    onChange,
}: {
    value: readonly string[];
    onChange: (ids: string[]) => void;
}) {
    const { t } = useI18n();
    const tz = useTimeZone();
    const [text, setText] = useState('');
    const found = useStartedCampaigns(useDebounced(text, 250), true);
    const full = value.length >= COMPARE_MAX;
    return (
        <>
            <TextField
                testID="compare-search"
                label={t('compare.searchCampaigns')}
                icon={Search}
                value={text}
                maxLength={100}
                autoCorrect={false}
                onChangeText={setText}
            />
            {found.data?.length ? (
                <SheetSection>
                    {found.data.map((c) => {
                        const on = value.includes(c.id);
                        return (
                            <SheetRow
                                key={c.id}
                                testID={`compare-pick-${c.id}`}
                                title={c.name}
                                subtitle={[
                                    c.started_at
                                        ? tz.format(c.started_at, {
                                              day: 'numeric',
                                              month: 'short',
                                              year: 'numeric',
                                          })
                                        : null,
                                    ...(c.labels ?? []).map((l) => l.name),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                choice="checkbox"
                                checked={on}
                                disabled={full && !on}
                                onPress={() =>
                                    onChange(
                                        on
                                            ? value.filter((x) => x !== c.id)
                                            : [...value, c.id],
                                    )
                                }
                            />
                        );
                    })}
                </SheetSection>
            ) : (
                <SheetText kind="note">
                    {found.isPending
                        ? t('common.loading')
                        : t('compare.noCampaigns')}
                </SheetText>
            )}
        </>
    );
}
