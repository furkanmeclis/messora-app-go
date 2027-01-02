import {
    CheckCheck,
    Contact as ContactIcon,
    SearchX,
    Tag as TagIcon,
    UserPlus,
} from 'lucide-react-native';
import { memo, useMemo } from 'react';
import { Linking, Text, View } from 'react-native';

import { useCan, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Avatar,
    Cell,
    ChipBar,
    ChoiceMark,
    ContextMenu,
    FLOATING_BAR_SPACE,
    MAX_FONT_SCALE,
    MenuChip,
    NativeList,
    Notice,
    systemType,
    type MenuItem,
} from '@/ui/kit';

import { useContactList } from './api';
import { displayName, formatAddress, type Contact } from './helpers';
import { isSelected, type Selection } from './selection';

const AVATAR = 44;
/** The check column in selection mode. */
const CHECK = 24;

const Row = memo(function Row({
    c,
    selected,
    canUpdate,
    selecting,
    checked,
    onPress,
    onToggle,
    onStartSelect,
    onEdit,
}: {
    c: Contact;
    selected: boolean;
    canUpdate: boolean;
    selecting: boolean;
    checked: boolean;
    onPress: (c: Contact) => void;
    onToggle: (id: string) => void;
    onStartSelect?: (id: string) => void;
    onEdit: (c: Contact) => void;
}) {
    const t = useT();
    const name = displayName(t, c);
    const phone = formatAddress(c);
    const tags = c.tags.slice(0, 3).map((tag) => tag.name);
    const menu: MenuItem[] = [
        { id: 'open', title: t('common.open'), icon: 'person.crop.circle' },
        {
            id: 'select',
            title: t('contacts.selectRow'),
            icon: 'checkmark.circle',
            hidden: !onStartSelect || selecting,
        },
        {
            id: 'edit',
            title: t('common.edit'),
            icon: 'pencil',
            hidden: !canUpdate,
        },
        {
            id: 'call',
            title: t('contacts.call'),
            icon: 'phone',
            hidden: !c.phone,
        },
    ];
    const onMenu = (id: string) => {
        if (id === 'open') onPress(c);
        else if (id === 'select') onStartSelect?.(c.id);
        else if (id === 'edit') onEdit(c);
        else if (id === 'call') void Linking.openURL(`tel:${c.phone}`);
    };
    const label = [name, phone, ...tags].join(', ');
    const cell = (onLongPress?: () => void) => (
        <Cell
            testID={`contact-row-${c.id}`}
            leading={
                selecting ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                        }}
                    >
                        <ChoiceMark kind="checkbox" on={checked} />
                        <Avatar name={name} size={AVATAR} />
                    </View>
                ) : (
                    <Avatar name={name} size={AVATAR} />
                )
            }
            title={name}
            subtitle={[phone, ...tags].join(' · ')}
            selected={selecting ? checked : selected}
            onPress={selecting ? () => onToggle(c.id) : () => onPress(c)}
            onLongPress={onLongPress}
            accessibilityLabel={
                selecting
                    ? `${label}, ${checked ? t('contacts.checked') : t('contacts.notChecked')}`
                    : label
            }
        />
    );
    // While selecting, a tap ticks the row and the menu stays away.
    if (selecting) return cell();
    return (
        <ContextMenu items={menu} onSelect={onMenu} title={name}>
            {({ onLongPress }) => cell(onLongPress)}
        </ContextMenu>
    );
});

/**
 * The contact list: a tag filter, the total, rows with the phone and the
 * first tags, a long-press menu, pull to refresh and cursor pages. The
 * search text comes from the screen's native search bar.
 * `selectedId` highlights the row shown beside it on tablets. With an
 * active `selection`, rows show a check and a tap ticks them.
 */
export function ContactList({
    query = '',
    tagId,
    onTagChange,
    selectedId,
    onSelect,
    selection,
    onToggle,
    onStartSelect,
    onEdit,
    total,
    onAdd,
}: {
    query?: string;
    /** The tag filter ('-' for all). */
    tagId: string;
    onTagChange: (id: string) => void;
    selectedId?: string;
    onSelect: (c: Contact) => void;
    selection?: Selection;
    onToggle?: (id: string) => void;
    onStartSelect?: (id: string) => void;
    onEdit?: (c: Contact) => void;
    /** How many contacts match the filter, once known. */
    total?: number;
    /** Adding a contact, when the role may. */
    onAdd?: () => void;
}) {
    const t = useT();
    const can = useCan();
    const { colors, spacing } = useTheme();
    const tags = useTags();
    const list = useContactList({
        q: query,
        tagId: tagId === '-' ? undefined : tagId,
    });
    const items = useMemo(
        () => list.data?.pages.flatMap((p) => p.data) ?? [],
        [list.data],
    );
    const filtered = Boolean(query || tagId !== '-');
    const canUpdate = can('contacts.update');
    const selecting = Boolean(selection?.active);

    const add = onAdd && {
        label: t('contacts.add'),
        icon: UserPlus,
        onPress: onAdd,
    };

    const header = (
        <View>
            <OfflineBanner />
            {(tags.data && tags.data.length > 0) ||
            typeof total === 'number' ? (
                <ChipBar label={t('contacts.tagsFilter')}>
                    {tags.data && tags.data.length > 0 ? (
                        <MenuChip
                            testID="contacts-tags"
                            icon={TagIcon}
                            label={t('contacts.tags')}
                            value={tagId}
                            options={[
                                { id: '-', title: t('contacts.allTags') },
                                ...tags.data.slice(0, 60).map((tag) => ({
                                    id: tag.id,
                                    title: tag.name,
                                })),
                            ]}
                            onChange={onTagChange}
                        />
                    ) : null}
                    {typeof total === 'number' ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.textMuted,
                                    marginLeft: spacing.xs,
                                },
                            ]}
                        >
                            {t('contacts.count', { count: total })}
                        </Text>
                    ) : null}
                </ChipBar>
            ) : null}
            {selection?.active && selection.all ? (
                // Everyone, also the rows not loaded yet: that must be said.
                <View
                    style={{
                        paddingHorizontal: spacing.lg,
                        paddingBottom: spacing.sm,
                    }}
                >
                    <Notice
                        testID="contacts-all-selected"
                        icon={CheckCheck}
                        title={
                            total === undefined
                                ? t('contacts.allSelectedTitle')
                                : t('contacts.allSelectedCount', {
                                      count: Math.max(
                                          0,
                                          total - selection.ids.length,
                                      ),
                                  })
                        }
                        body={
                            filtered
                                ? t('contacts.allSelectedFilter')
                                : t('contacts.allSelectedBody')
                        }
                    />
                </View>
            ) : null}
        </View>
    );

    return (
        <NativeList
            testID="contacts-list"
            query={list}
            data={items}
            keyExtractor={(c) => c.id}
            extraData={`${selectedId}|${selecting}|${selection?.all}|${selection?.ids.join(',')}`}
            header={header}
            bottomExtra={selecting ? FLOATING_BAR_SPACE : 0}
            separatorInset={
                spacing.lg + AVATAR + 12 + (selecting ? CHECK + 12 : 0)
            }
            empty={
                filtered
                    ? {
                          icon: SearchX,
                          title: t('contacts.noResults'),
                          body: t('contacts.noResultsBody'),
                      }
                    : {
                          icon: ContactIcon,
                          title: t('contacts.emptyTitle'),
                          body: t('contacts.emptyBody'),
                          action: add,
                      }
            }
            renderItem={({ item }) => (
                <Row
                    c={item}
                    selected={item.id === selectedId}
                    canUpdate={canUpdate}
                    selecting={selecting}
                    checked={selection ? isSelected(selection, item.id) : false}
                    onPress={onSelect}
                    onToggle={onToggle ?? noop}
                    onStartSelect={onStartSelect}
                    onEdit={onEdit ?? noop}
                />
            )}
        />
    );
}

function noop() {}
