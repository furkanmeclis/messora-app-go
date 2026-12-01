import { useRouter } from 'expo-router';
import { Contact as ContactIcon, SearchX } from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { useCan, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    Avatar,
    Cell,
    ChipBar,
    ContextMenu,
    MAX_FONT_SCALE,
    MenuChip,
    NativeList,
    systemType,
    type MenuItem,
} from '@/ui/kit';

import { useContactList } from './api';
import { displayName, formatPhone, type Contact } from './helpers';

const AVATAR = 44;

const Row = memo(function Row({
    c,
    selected,
    canUpdate,
    onPress,
}: {
    c: Contact;
    selected: boolean;
    canUpdate: boolean;
    onPress: (c: Contact) => void;
}) {
    const t = useT();
    const router = useRouter();
    const name = displayName(c);
    const phone = formatPhone(c.phone);
    const tags = c.tags.slice(0, 3).map((tag) => tag.name);
    const menu: MenuItem[] = [
        { id: 'open', title: t('common.open'), icon: 'person.crop.circle' },
        {
            id: 'edit',
            title: t('common.edit'),
            icon: 'pencil',
            hidden: !canUpdate,
        },
        { id: 'call', title: t('contacts.call'), icon: 'phone' },
    ];
    const onMenu = (id: string) => {
        if (id === 'open') onPress(c);
        else if (id === 'edit')
            router.push({
                pathname: '/contacts/edit',
                params: { id: c.id },
            } as never);
        else if (id === 'call') void Linking.openURL(`tel:${c.phone}`);
    };
    return (
        <ContextMenu items={menu} onSelect={onMenu} title={name}>
            {({ onLongPress }) => (
                <Cell
                    testID={`contact-row-${c.id}`}
                    leading={<Avatar name={name} size={AVATAR} />}
                    title={name}
                    subtitle={[phone, ...tags].join(' · ')}
                    selected={selected}
                    onPress={() => onPress(c)}
                    onLongPress={onLongPress}
                    accessibilityLabel={[name, phone, ...tags].join(', ')}
                />
            )}
        </ContextMenu>
    );
});

/**
 * The contact list: a tag filter, the total, rows with the phone and the
 * first tags, a long-press menu, pull to refresh and cursor pages. The
 * search text comes from the screen's native search bar.
 * `selectedId` highlights the row shown beside it on tablets.
 */
export function ContactList({
    query = '',
    selectedId,
    onSelect,
}: {
    query?: string;
    selectedId?: string;
    onSelect: (c: Contact) => void;
}) {
    const t = useT();
    const can = useCan();
    const { colors, spacing } = useTheme();
    const [tagId, setTagId] = useState<string>('-');
    const tags = useTags();
    const list = useContactList({
        q: query,
        tagId: tagId === '-' ? undefined : tagId,
    });
    const items = useMemo(
        () => list.data?.pages.flatMap((p) => p.data) ?? [],
        [list.data],
    );
    const total = list.data?.pages[0]?.meta.total;
    const filtered = Boolean(query || tagId !== '-');
    const canUpdate = can('contacts.update');

    const header = (
        <View>
            <OfflineBanner />
            {(tags.data && tags.data.length > 0) ||
            typeof total === 'number' ? (
                <ChipBar label={t('contacts.tagsFilter')}>
                    {tags.data && tags.data.length > 0 ? (
                        <MenuChip
                            testID="contacts-tags"
                            label={t('contacts.tags')}
                            value={tagId}
                            options={[
                                { id: '-', title: t('contacts.allTags') },
                                ...tags.data.slice(0, 60).map((tag) => ({
                                    id: tag.id,
                                    title: tag.name,
                                })),
                            ]}
                            onChange={setTagId}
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
        </View>
    );

    return (
        <NativeList
            testID="contacts-list"
            query={list}
            data={items}
            keyExtractor={(c) => c.id}
            extraData={selectedId}
            header={header}
            separatorInset={spacing.lg + AVATAR + 12}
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
                      }
            }
            renderItem={({ item }) => (
                <Row
                    c={item}
                    selected={item.id === selectedId}
                    canUpdate={canUpdate}
                    onPress={onSelect}
                />
            )}
        />
    );
}
