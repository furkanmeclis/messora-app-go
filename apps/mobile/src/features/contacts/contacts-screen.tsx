import { File, Paths } from 'expo-file-system';
import { Stack, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Ellipsis, UserPlus } from 'lucide-react-native';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useTags } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    ActionMenu,
    HeaderButton,
    HeaderTextButton,
    NativeSheet,
    SheetRow,
    searchBarOptions,
    useToast,
    type MenuItem,
} from '@/ui/kit';

import { useBulkContacts, useContactList } from './api';
import { ContactDetail, NoContactSelected } from './contact-detail';
import { ContactList } from './contact-list';
import { useDebounced } from './parts';
import {
    allSelected,
    bulkTarget,
    NO_SELECTION,
    selectedCount,
    selectedLoaded,
    selectionReducer,
    singleSelected,
    toVCard,
} from './selection';
import { TagDot } from './tag-picker';

/**
 * The contacts tab: a native large title with a search bar and the add
 * action, then the list. Phones push a contact's screen; wide windows keep
 * the list and the selected contact side by side.
 *
 * "Select" (in the header, or a row's long-press menu) turns the list into
 * a selection: rows show checks, the header has select all, the count and
 * a native menu of bulk actions (tags, a conversation for one contact, a
 * vCard to share, delete), each shown only with the permission it needs.
 */
export function ContactsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const can = useCan();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const [tagId, setTagId] = useState('-');
    const query = useDebounced(q.trim(), 300);
    const filter = useMemo(
        () => ({ q: query, tagId: tagId === '-' ? undefined : tagId }),
        [query, tagId],
    );
    // The list's own query (same cache): the loaded rows and the total.
    const list = useContactList(filter);
    const items = useMemo(
        () => list.data?.pages.flatMap((p) => p.data) ?? [],
        [list.data],
    );
    const total = list.data?.pages[0]?.meta.total;
    const [selection, dispatch] = useReducer(selectionReducer, NO_SELECTION);
    const [tagSheet, setTagSheet] = useState<'add' | 'remove' | null>(null);
    const tags = useTags();
    const bulk = useBulkContacts();
    const count = selectedCount(selection, total);
    const everything = allSelected(selection, total);
    const one = singleSelected(selection, items, total);

    // Another search or tag is another list: the selection starts over.
    useEffect(() => {
        dispatch({ type: 'clear' });
    }, [filter]);

    const canUpdate = can('contacts.update');
    const canDelete = can('contacts.delete');
    const canMessage = can('conversations.reply');

    const run = (
        body: Omit<
            Parameters<typeof bulk.mutate>[0],
            'ids' | 'filter' | 'exclude_ids'
        >,
        done: (affected: number) => string,
    ) => {
        const target = bulkTarget(selection, filter);
        if (!target) {
            toast.show(t('contacts.bulkTooMany'), 'error');
            return;
        }
        bulk.mutate(
            { ...body, ...target },
            {
                onSuccess: (r) => {
                    toast.show(done(r.affected), 'success');
                    dispatch({ type: 'exit' });
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );
    };

    const shareVCard = async () => {
        const rows = selectedLoaded(selection, items);
        if (!rows.length) return;
        if (rows.length < count)
            toast.show(
                t('contacts.shareNotLoaded', { count: rows.length }),
                'info',
            );
        try {
            const file = new File(
                Paths.cache,
                rows.length === 1
                    ? `${(rows[0]!.name || rows[0]!.phone).replace(/[^\w.\- ]+/g, '_')}.vcf`
                    : `contacts-${rows.length}.vcf`,
            );
            if (file.exists) file.delete();
            file.create();
            file.write(toVCard(rows));
            if (await Sharing.isAvailableAsync())
                await Sharing.shareAsync(file.uri, {
                    mimeType: 'text/vcard',
                    UTI: 'public.vcard',
                    dialogTitle: t('contacts.bulkShare'),
                });
        } catch (err) {
            toast.show(errorMessage(t, err), 'error');
        }
    };

    const confirmDelete = () =>
        Alert.alert(
            t('contacts.bulkDeleteConfirm', { count }),
            t('contacts.bulkDeleteBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('common.delete'),
                    style: 'destructive',
                    onPress: () =>
                        run({ action: 'delete' }, (n) =>
                            t('contacts.bulkDeleted', { count: n }),
                        ),
                },
            ],
        );

    const actions: MenuItem[] = [
        {
            id: 'tags',
            title: '',
            inline: true,
            hidden: !canUpdate,
            children: [
                {
                    id: 'add-tag',
                    title: t('contacts.bulkAddTag'),
                    icon: 'tag',
                    disabled: count === 0,
                },
                {
                    id: 'remove-tag',
                    title: t('contacts.bulkRemoveTag'),
                    icon: 'tag.slash',
                    disabled: count === 0,
                },
            ],
        },
        {
            id: 'message',
            title: t('contacts.bulkMessage'),
            icon: 'bubble.left.and.bubble.right',
            hidden: !canMessage,
            disabled: !one,
        },
        {
            id: 'share',
            title: t('contacts.bulkShare'),
            icon: 'square.and.arrow.up',
            disabled: selectedLoaded(selection, items).length === 0,
        },
        {
            id: 'delete',
            title: t('contacts.bulkDelete'),
            icon: 'trash',
            destructive: true,
            hidden: !canDelete,
            disabled: count === 0,
        },
    ];
    const onAction = (id: string) => {
        if (id === 'add-tag') setTagSheet('add');
        else if (id === 'remove-tag') setTagSheet('remove');
        else if (id === 'message' && one) {
            dispatch({ type: 'exit' });
            router.push({
                pathname: '/inbox/new',
                params: { contact: one.id },
            } as never);
        } else if (id === 'share') void shareVCard();
        else if (id === 'delete') confirmDelete();
    };
    const pickTag = (tag: { id: string }) => {
        const mode = tagSheet;
        setTagSheet(null);
        if (mode === 'add')
            run({ action: 'add_tag', tag_id: tag.id }, (n) =>
                t('contacts.bulkTagged', { count: n }),
            );
        else if (mode === 'remove')
            run({ action: 'remove_tag', tag_id: tag.id }, (n) =>
                t('contacts.bulkUntagged', { count: n }),
            );
    };

    const listView = (
        <ContactList
            query={query}
            tagId={tagId}
            onTagChange={setTagId}
            selectedId={split ? selected : undefined}
            onSelect={(c) =>
                split
                    ? setSelected(c.id)
                    : router.push(`/contacts/${c.id}` as never)
            }
            selection={selection}
            onToggle={(id) => dispatch({ type: 'toggle', id })}
            onStartSelect={(id) => dispatch({ type: 'start', id })}
        />
    );

    const header = selection.active
        ? {
              title:
                  count > 0
                      ? t('contacts.selectedCount', { count })
                      : t('contacts.selectTitle'),
              headerLargeTitle: false,
              headerLeft: () => (
                  <HeaderTextButton
                      testID="contacts-select-all"
                      label={
                          everything
                              ? t('contacts.deselectAll')
                              : t('contacts.selectAll')
                      }
                      disabled={!total}
                      onPress={() =>
                          dispatch({
                              type: everything ? 'clear' : 'selectAll',
                          })
                      }
                  />
              ),
              headerRight: () => (
                  <View
                      style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                      }}
                  >
                      <ActionMenu
                          testID="contacts-bulk"
                          label={t('contacts.selectionActions')}
                          title={t('contacts.selectedCount', { count })}
                          items={actions}
                          onSelect={onAction}
                      >
                          <Ellipsis
                              color={
                                  count > 0 && !bulk.isPending
                                      ? colors.primary
                                      : colors.textMuted
                              }
                              size={22}
                          />
                      </ActionMenu>
                      <HeaderTextButton
                          testID="contacts-select-done"
                          label={t('common.done')}
                          prominent
                          loading={bulk.isPending}
                          onPress={() => dispatch({ type: 'exit' })}
                      />
                  </View>
              ),
          }
        : {
              title: t('contacts.title'),
              headerLargeTitle: Platform.OS === 'ios',
              headerLeft: undefined,
              headerRight: () => (
                  <View
                      style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                      }}
                  >
                      {items.length > 0 ? (
                          <HeaderTextButton
                              testID="contacts-select"
                              label={t('contacts.select')}
                              onPress={() => dispatch({ type: 'start' })}
                          />
                      ) : null}
                      {can('contacts.create') ? (
                          <HeaderButton
                              testID="contacts-add"
                              icon={UserPlus}
                              label={t('contacts.add')}
                              onPress={() =>
                                  router.push('/contacts/new' as never)
                              }
                          />
                      ) : null}
                  </View>
              ),
          };

    return (
        <View testID="contacts-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    ...header,
                    headerSearchBarOptions: searchBarOptions({
                        placeholder: t('contacts.searchPlaceholder'),
                        onChange: setQ,
                    }),
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        testID="split-list"
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {listView}
                    </View>
                    <View testID="split-detail" style={{ flex: 1 }}>
                        {selected ? (
                            <ContactDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <NoContactSelected />
                        )}
                    </View>
                </View>
            ) : (
                listView
            )}
            <NativeSheet
                visible={tagSheet !== null}
                onClose={() => setTagSheet(null)}
                title={
                    tagSheet === 'remove'
                        ? t('contacts.bulkRemoveTag')
                        : t('contacts.bulkAddTag')
                }
                size="half"
                testID="bulk-tag-sheet"
            >
                <ScrollView accessibilityLabel={t('contacts.pickTag')}>
                    {(tags.data ?? []).map((tag) => (
                        <SheetRow
                            key={tag.id}
                            testID={`bulk-tag-${tag.id}`}
                            title={tag.name}
                            leading={<TagDot color={tag.color} />}
                            onPress={() => pickTag(tag)}
                        />
                    ))}
                    {tags.data && tags.data.length === 0 ? (
                        <SheetRow title={t('contacts.noTags')} disabled />
                    ) : null}
                </ScrollView>
            </NativeSheet>
        </View>
    );
}
