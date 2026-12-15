import { File, Paths } from 'expo-file-system';
import { Stack, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
    FileDown,
    FolderPlus,
    ListChecks,
    MessageCircle,
    Share2,
    Tag as TagIcon,
    Trash2,
    UserPlus,
} from 'lucide-react-native';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { ApiError, isNetworkError } from '@/api/errors';
import { useApi, useCan, useTags } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { contactAddress } from '@/features/contacts/label';
import { useT } from '@/i18n/i18n';
import { useHideTabBar } from '@/navigation/tab-bar';
import {
    FloatingBar,
    HeaderButton,
    HeaderTextButton,
    searchBarOptions,
    tabTitleOptions,
    useToast,
    type BarAction,
} from '@/ui/kit';

import { useBulkContacts, useContactCount, useContactList } from './api';
import { ContactDetail, NoContactSelected } from './contact-detail';
import { ContactFormSheet } from './contact-form';
import { ContactList } from './contact-list';
import { exportContacts } from './export';
import { BulkGroupSheet, type BulkGroupChoice } from './group-sheet';
import { displayName, type Contact } from './helpers';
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
import { BulkTagSheet } from './tag-picker';

/**
 * The contacts tab: the title with export, select and add beside it, a
 * search bar, then the list. Phones push a contact's screen; wide windows
 * keep the list and the selected contact side by side.
 *
 * "Select" (in the header, or a row's long-press menu) turns the list into
 * a selection: rows show checkboxes, the header has select all, the count
 * and Done, and the tab bar makes room for a floating bar with what can be
 * done (tags, a group, a conversation with one contact, a vCard to share,
 * delete), each with the permission it needs. Select all means everyone who
 * matches the search and the tag, also the pages not loaded yet; the list
 * says so. The export is the same list as CSV (contacts.export).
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
    const counted = useContactCount(filter).data ?? undefined;
    // Without an answer (offline, an error) a fully loaded list counts too.
    const total =
        counted ??
        (list.data && !list.hasNextPage && !list.isPlaceholderData
            ? items.length
            : undefined);
    const [selection, dispatch] = useReducer(selectionReducer, NO_SELECTION);
    // `n` counts the openings: each starts with nothing picked.
    const [tagSheet, setTagSheet] = useState({ open: false, n: 0 });
    const [groupSheet, setGroupSheet] = useState({ open: false, n: 0 });
    const [form, setForm] = useState<{
        open: boolean;
        n: number;
        contact?: Contact;
        /** Saved: the next opening starts empty. */
        saved?: boolean;
    }>({ open: false, n: 0 });
    const [tagging, setTagging] = useState(false);
    const [exporting, setExporting] = useState(false);
    const tags = useTags();
    const bulk = useBulkContacts();
    const count = selectedCount(selection, total);
    const some = count === undefined || count > 0;
    const everything = allSelected(selection, total);
    const one = singleSelected(selection, items, total);

    // Another search or tag is another list: the selection starts over.
    useEffect(() => {
        dispatch({ type: 'clear' });
    }, [filter]);

    useHideTabBar(selection.active);
    useEffect(() => {
        if (!selection.active) return;
        const back = BackHandler.addEventListener('hardwareBackPress', () => {
            dispatch({ type: 'exit' });
            return true;
        });
        return () => back.remove();
    }, [selection.active]);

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
        if (count === undefined || rows.length < count)
            toast.show(
                t('contacts.shareNotLoaded', { count: rows.length }),
                'info',
            );
        try {
            const file = new File(
                Paths.cache,
                rows.length === 1
                    ? `${(rows[0]!.name || contactAddress(rows[0]!) || 'contact').replace(/[^\w.\- ]+/g, '_')}.vcf`
                    : `contacts-${rows.length}.vcf`,
            );
            if (file.exists) file.delete();
            file.create();
            file.write(toVCard(t, rows));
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
            t('contacts.bulkDeleteConfirm', { count: count ?? 0 }),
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

    const selectedLabel =
        count === undefined
            ? t('contacts.allSelectedTitle')
            : t('contacts.selectedCount', { count });
    const actions: BarAction[] = [
        ...(canUpdate
            ? [
                  {
                      key: 'tags',
                      testID: 'bulk-tags',
                      label: t('contacts.barTags'),
                      icon: TagIcon,
                      disabled: !some,
                      onPress: () =>
                          setTagSheet((s) => ({ open: true, n: s.n + 1 })),
                  },
                  {
                      key: 'group',
                      testID: 'bulk-group',
                      label: t('contacts.barGroup'),
                      icon: FolderPlus,
                      disabled: !some,
                      onPress: () =>
                          setGroupSheet((s) => ({ open: true, n: s.n + 1 })),
                  },
              ]
            : []),
        ...(canMessage
            ? [
                  {
                      key: 'message',
                      testID: 'bulk-message',
                      label: t('contacts.messageShort'),
                      accessibilityLabel: t('contacts.bulkMessage'),
                      icon: MessageCircle,
                      disabled: !one,
                      onPress: () => {
                          if (!one) return;
                          dispatch({ type: 'exit' });
                          router.push({
                              pathname: '/inbox/new',
                              params: { contact: one.id },
                          } as never);
                      },
                  },
              ]
            : []),
        {
            key: 'share',
            testID: 'bulk-share',
            label: t('common.share'),
            accessibilityLabel: t('contacts.bulkShare'),
            icon: Share2,
            disabled: selectedLoaded(selection, items).length === 0,
            onPress: () => void shareVCard(),
        },
        ...(canDelete
            ? [
                  {
                      key: 'delete',
                      testID: 'bulk-delete',
                      label: t('contacts.bulkDelete'),
                      icon: Trash2,
                      destructive: true,
                      // Deleting says how many: it waits for the number.
                      disabled: !count,
                      onPress: confirmDelete,
                  },
              ]
            : []),
    ];
    const applyGroup = (choice: BulkGroupChoice) => {
        setGroupSheet((s) => ({ ...s, open: false }));
        run({ action: choice.action, group_id: choice.groupId }, (n) =>
            n === 0
                ? t('contacts.bulkNothing')
                : t(
                      choice.action === 'add_to_group'
                          ? 'contacts.bulkGroupAdded'
                          : 'contacts.bulkGroupRemoved',
                      { count: n, group: choice.name },
                  ),
        );
    };
    const applyTags = async (choice: BulkTagChoice) => {
        setTagSheet((s) => ({ ...s, open: false }));
        const target = bulkTarget(selection, filter);
        if (!target) {
            toast.show(t('contacts.bulkTooMany'), 'error');
            return;
        }
        const steps = bulkTagSteps(choice, tags.data ?? [], filter.tagId);
        const add = choice.mode === 'add';
        if (!steps.length) return;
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
                    count: count ?? most,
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

    const saved = (c: Contact) => {
        const isNew = !form.contact;
        toast.show(
            isNew
                ? t('contacts.created_toast', { name: displayName(t, c) })
                : t('contacts.saved'),
            'success',
        );
        setForm((f) => ({ ...f, open: false, saved: true }));
        if (!isNew) return;
        if (split) setSelected(c.id);
        else router.push(`/contacts/${c.id}` as never);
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
            onEdit={(c) =>
                setForm((f) => ({ open: true, n: f.n + 1, contact: c }))
            }
            total={total}
        />
    );

    const header = selection.active
        ? {
              title: some ? selectedLabel : t('contacts.selectTitle'),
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
                      disabled={!items.length || busy}
                      onPress={() =>
                          dispatch({
                              type: everything ? 'clear' : 'selectAll',
                          })
                      }
                  />
              ),
              headerRight: () => (
                  <HeaderTextButton
                      testID="contacts-select-done"
                      label={t('common.done')}
                      prominent
                      onPress={() => dispatch({ type: 'exit' })}
                  />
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
                      {can('contacts.export') && items.length > 0 ? (
                          exporting ? (
                              <ActivityIndicator
                                  testID="contacts-exporting"
                                  color={colors.primary}
                                  accessibilityLabel={t('contacts.exporting')}
                                  style={{ width: 36, height: 36 }}
                              />
                          ) : (
                              <HeaderButton
                                  testID="contacts-export"
                                  icon={FileDown}
                                  label={
                                      total === undefined
                                          ? t('contacts.exportCsv')
                                          : t('contacts.exportCsvCount', {
                                                count: total,
                                            })
                                  }
                                  onPress={() => void exportList()}
                              />
                          )
                      ) : null}
                      {items.length > 0 ? (
                          <HeaderButton
                              testID="contacts-select"
                              icon={ListChecks}
                              label={t('contacts.selectTitle')}
                              onPress={() => dispatch({ type: 'start' })}
                          />
                      ) : null}
                      {can('contacts.create') ? (
                          <HeaderButton
                              testID="contacts-add"
                              icon={UserPlus}
                              label={t('contacts.add')}
                              onPress={() =>
                                  setForm((f) => ({
                                      open: true,
                                      // What was typed is still there until
                                      // it is saved.
                                      n: f.contact || f.saved ? f.n + 1 : f.n,
                                  }))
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
            {selection.active ? (
                <FloatingBar
                    testID="contacts-bulk"
                    label={t('contacts.selectionActions')}
                    actions={actions}
                    busy={busy}
                />
            ) : null}
            <BulkTagSheet
                key={`tags-${tagSheet.n}`}
                visible={tagSheet.open}
                subtitle={selectedLabel}
                tags={tags.data}
                onClose={() => setTagSheet((s) => ({ ...s, open: false }))}
                onApply={(choice) => void applyTags(choice)}
            />
            <BulkGroupSheet
                key={`group-${groupSheet.n}`}
                visible={groupSheet.open}
                subtitle={selectedLabel}
                onClose={() => setGroupSheet((s) => ({ ...s, open: false }))}
                onApply={applyGroup}
            />
            <ContactFormSheet
                key={`form-${form.n}`}
                visible={form.open}
                contact={form.contact}
                onClose={() => setForm((f) => ({ ...f, open: false }))}
                onSaved={saved}
            />
        </View>
    );
}
