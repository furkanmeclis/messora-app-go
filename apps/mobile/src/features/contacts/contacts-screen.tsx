import { File, Paths } from 'expo-file-system';
import { Stack, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { Ellipsis, UserPlus } from 'lucide-react-native';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { ApiError, isNetworkError } from '@/api/errors';
import { useApi, useCan, useTags } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    ActionMenu,
    HeaderButton,
    HeaderTextButton,
    searchBarOptions,
    tabTitleOptions,
    useToast,
    type MenuItem,
} from '@/ui/kit';

import { useBulkContacts, useContactList } from './api';
import { BulkTagSheet } from './bulk-tag-sheet';
import { ContactDetail, NoContactSelected } from './contact-detail';
import { ContactList } from './contact-list';
import { exportContacts } from './export';
import { useDebounced } from './parts';
import {
    allSelected,
    bulkTagSteps,
    bulkTarget,
    NO_SELECTION,
    selectedCount,
    selectedLoaded,
    selectionReducer,
    singleSelected,
    toVCard,
    type BulkTagChoice,
} from './selection';

/**
 * The contacts tab: a native large title with a search bar and the add
 * action, then the list. Phones push a contact's screen; wide windows keep
 * the list and the selected contact side by side.
 *
 * "Select" (in the header, or a row's long-press menu) turns the list into
 * a selection: rows show checks, the header has select all, the count and
 * a native menu of bulk actions (tags, a conversation for one contact, a
 * vCard to share, delete), each shown only with the permission it needs.
 * Outside the selection, the header's menu exports the list (with its
 * search and tag filter) as CSV for roles with contacts.export.
 */
export function ContactsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { api } = useApi();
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
    // `n` counts the openings: each starts with nothing picked.
    const [tagSheet, setTagSheet] = useState<{
        mode: 'add' | 'remove';
        open: boolean;
        n: number;
    }>({ mode: 'add', open: false, n: 0 });
    const [tagging, setTagging] = useState(false);
    const [exporting, setExporting] = useState(false);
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
    const busy = bulk.isPending || tagging;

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
        if (id === 'add-tag' || id === 'remove-tag')
            setTagSheet((s) => ({
                mode: id === 'add-tag' ? 'add' : 'remove',
                open: true,
                n: s.n + 1,
            }));
        else if (id === 'message' && one) {
            dispatch({ type: 'exit' });
            router.push({
                pathname: '/inbox/new',
                params: { contact: one.id },
            } as never);
        } else if (id === 'share') void shareVCard();
        else if (id === 'delete') confirmDelete();
    };
    const applyTags = async (choice: BulkTagChoice) => {
        setTagSheet((s) => ({ ...s, open: false }));
        const target = bulkTarget(selection, filter);
        if (!target) {
            toast.show(t('contacts.bulkTooMany'), 'error');
            return;
        }
        const steps = bulkTagSteps(choice, filter.tagId);
        const add = choice.mode === 'add';
        const affected: number[] = [];
        setTagging(true);
        try {
            for (const step of steps)
                affected.push(
                    (await bulk.mutateAsync({ ...step, ...target })).affected,
                );
        } catch (err) {
            const reason = errorMessage(t, err);
            // The selection stays: applying again skips what is done.
            toast.show(
                affected.length
                    ? t('contacts.bulkTagsPartial', {
                          done: affected.length,
                          total: steps.length,
                          reason,
                      })
                    : reason,
                'error',
            );
            return;
        } finally {
            setTagging(false);
        }
        dispatch({ type: 'exit' });
        const most = Math.max(...affected);
        if (most === 0) toast.show(t('contacts.bulkNothing'), 'info');
        else if (steps.length === 1)
            toast.show(
                t(add ? 'contacts.bulkTagged' : 'contacts.bulkUntagged', {
                    count: most,
                }),
                'success',
            );
        else
            toast.show(
                t(add ? 'contacts.bulkTagsAdded' : 'contacts.bulkTagsRemoved', {
                    tags: steps.length,
                    count,
                }),
                'success',
            );
    };

    const exportList = async () => {
        setExporting(true);
        try {
            if (!(await exportContacts(api, filter, t('contacts.exportCsv'))))
                toast.show(t('contacts.shareUnavailable'), 'error');
        } catch (err) {
            toast.show(
                err instanceof ApiError || isNetworkError(err)
                    ? errorMessage(t, err)
                    : t('contacts.exportFailed'),
                'error',
            );
        } finally {
            setExporting(false);
        }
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
              headerTitle: undefined,
              unstable_headerLeftItems: undefined,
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
                                  count > 0 && !busy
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
                          loading={busy}
                          onPress={() => dispatch({ type: 'exit' })}
                      />
                  </View>
              ),
          }
        : {
              ...tabTitleOptions(t('contacts.title')),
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
                      {can('contacts.export') && items.length > 0 ? (
                          <ActionMenu
                              testID="contacts-more"
                              label={
                                  exporting
                                      ? t('contacts.exporting')
                                      : t('contacts.more')
                              }
                              items={[
                                  {
                                      id: 'export',
                                      title:
                                          typeof total === 'number'
                                              ? t('contacts.exportCsvCount', {
                                                    count: total,
                                                })
                                              : t('contacts.exportCsv'),
                                      icon: 'square.and.arrow.up',
                                      disabled: exporting,
                                  },
                              ]}
                              onSelect={() => void exportList()}
                          >
                              {exporting ? (
                                  <ActivityIndicator color={colors.primary} />
                              ) : (
                                  <Ellipsis color={colors.primary} size={22} />
                              )}
                          </ActionMenu>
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
            <BulkTagSheet
                key={tagSheet.n}
                mode={tagSheet.mode}
                visible={tagSheet.open}
                tags={tags.data}
                onClose={() => setTagSheet((s) => ({ ...s, open: false }))}
                onApply={(choice) => void applyTags(choice)}
            />
        </View>
    );
}
