import { Alert } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { isLocale, localeNames } from '@/i18n/config';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { FormItem, FormSection, Pill, useToast, type PillTone } from '@/ui/kit';

import {
    byKind,
    canRestore,
    itemStatus,
    metaList,
    metaTemplatesOf,
    needsRestore,
    useRestoreExtensionItems,
    useUninstallExtension,
    type InstalledItem,
    type ItemStatus,
    type UninstallResult,
} from './api';

type T = ReturnType<typeof useI18n>['t'];

const STATUS_TONE: Record<ItemStatus, PillTone> = {
    present: 'neutral',
    active: 'success',
    modified: 'warning',
    submitted: 'primary',
    missing: 'danger',
};

/** A language code as its name ("tr" → "Türkçe"). */
export const languageName = (l: string) => (isLocale(l) ? localeNames[l] : l);

/**
 * The installation's items grouped by kind, each with its real state (in
 * the workspace, edited, on, submitted to Meta, deleted) and, for a
 * template draft, the Meta templates of its name. A deleted or edited
 * automation or template draft restores on a tap, after a confirmation.
 */
export function InstalledItems({
    extensionKey,
    items,
    language,
}: {
    extensionKey: string;
    items: InstalledItem[];
    language: string;
}) {
    const { t } = useI18n();
    const restore = useRestore(extensionKey, language);
    return byKind(items).map(([kind, list]) => (
        <FormSection
            key={kind}
            title={t(`market.items.${kind}` as MessageKey)}
            footer={
                needsRestore(list).length > 0
                    ? t('market.restore.hint')
                    : undefined
            }
        >
            {list.map((it) => {
                const status = itemStatus(it);
                const meta = it.meta_templates ?? [];
                const notes = [
                    !it.created && it.exists ? t('market.install.reused') : '',
                    meta.length > 0
                        ? t('market.state.meta', { list: metaList(meta) })
                        : '',
                ].filter(Boolean);
                const stale = canRestore(it) && needsRestore([it]).length > 0;
                return (
                    <FormItem
                        key={`${it.kind}-${it.key}`}
                        testID={`installed-item-${it.key}`}
                        title={it.name}
                        subtitle={notes.length ? notes.join(' · ') : undefined}
                        trailing={
                            <Pill
                                testID={`installed-item-${it.key}-${status}`}
                                label={t(
                                    `market.state.${status}` as MessageKey,
                                )}
                                tone={STATUS_TONE[status]}
                            />
                        }
                        onPress={
                            stale && !restore.pending
                                ? () => restore.confirm([it], false)
                                : undefined
                        }
                    />
                );
            })}
        </FormSection>
    ));
}

/**
 * Restoring after a confirmation that names the language and lists the
 * edited items (their changes are overwritten). all restores every
 * deleted or edited item.
 */
export function useRestore(extensionKey: string, language: string) {
    const { t } = useI18n();
    const toast = useToast();
    const m = useRestoreExtensionItems();
    const confirm = (items: InstalledItem[], all: boolean) => {
        const first = items[0];
        if (!first) return;
        const edited = items.filter(
            (it) => it.state === 'present' && it.modified,
        );
        const body = [
            t('market.restore.body', { language: languageName(language) }),
            ...(edited.length > 0
                ? [
                      '',
                      t('market.restore.overwrite'),
                      ...edited.map((it) => `• ${it.name}`),
                  ]
                : []),
        ].join('\n');
        Alert.alert(
            all
                ? t('market.restore.titleAll', { count: items.length })
                : t('market.restore.title', { name: first.name }),
            body,
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('market.restore.confirm'),
                    onPress: () =>
                        m.mutate(
                            {
                                key: extensionKey,
                                items: all ? undefined : items,
                            },
                            {
                                onSuccess: () =>
                                    toast.show(
                                        t('market.restore.done'),
                                        'success',
                                    ),
                                onError: (err) =>
                                    toast.show(errorMessage(t, err), 'error'),
                            },
                        ),
                },
            ],
        );
    };
    return { confirm, pending: m.isPending };
}

/**
 * What an uninstall did, as the lines of an alert: removed, deleted at
 * Meta, refused by Meta and kept (with the reason). Empty when it only
 * removed items (a toast says enough).
 */
export function uninstallSummary(r: UninstallResult, t: T): string {
    const parts: string[][] = [];
    if (
        r.kept.length === 0 &&
        r.meta_deleted.length === 0 &&
        r.meta_failed.length === 0
    )
        return '';
    parts.push(
        r.removed.length === 0
            ? [t('market.uninstall.nothingRemoved')]
            : [
                  t('market.uninstall.removedTitle'),
                  ...r.removed.map((it) => `• ${it.name}`),
              ],
    );
    if (r.meta_deleted.length > 0)
        parts.push([
            t('market.uninstall.metaDeleted'),
            ...r.meta_deleted.map((m) => `• ${m.name} (${m.language})`),
        ]);
    if (r.meta_failed.length > 0)
        parts.push([
            t('market.uninstall.metaFailed'),
            ...r.meta_failed.map(
                (f) =>
                    `• ${f.template.name} (${f.template.language}): ${f.message}`,
            ),
        ]);
    if (r.kept.length > 0)
        parts.push([
            t('market.uninstall.keptTitle'),
            ...r.kept.map(
                (k) =>
                    `• ${k.item.name}: ${t(`market.uninstall.reasons.${k.reason}` as MessageKey)}`,
            ),
        ]);
    return parts.map((p) => p.join('\n')).join('\n\n');
}

/**
 * Removing an installation after a confirmation. When the pack's drafts
 * were submitted, the member may also delete those templates at Meta: a
 * second confirmation lists them and says it cannot be undone.
 */
export function useUninstall({
    extensionKey,
    name,
    items,
    onRemoved,
}: {
    extensionKey: string;
    name: string;
    items: InstalledItem[];
    onRemoved?: () => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const m = useUninstallExtension();
    const meta = metaTemplatesOf(items);

    const run = (deleteMeta: boolean) =>
        m.mutate(
            { key: extensionKey, deleteMeta },
            {
                onSuccess: (r) => {
                    onRemoved?.();
                    const done = t('market.uninstall.done', { name });
                    const summary = uninstallSummary(r, t);
                    if (summary) Alert.alert(done, summary);
                    else toast.show(done, 'success');
                },
                onError: (err) => toast.show(errorMessage(t, err), 'error'),
            },
        );

    const confirmMeta = () =>
        Alert.alert(
            t('market.uninstall.deleteMeta'),
            [
                t('market.uninstall.deleteMetaHint'),
                ...meta.map(
                    (x) =>
                        `• ${x.name} (${x.language}, ${x.status.toLowerCase()})`,
                ),
                '',
                t('market.uninstall.deleteMetaWarning'),
            ].join('\n'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('market.uninstall.withMeta'),
                    style: 'destructive',
                    onPress: () => run(true),
                },
            ],
        );

    const confirm = () =>
        Alert.alert(
            t('market.uninstall.title', { name }),
            t('market.uninstall.description'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('market.uninstall.confirm'),
                    style: 'destructive',
                    onPress: () => run(false),
                },
                ...(meta.length > 0
                    ? [
                          {
                              text: t('market.uninstall.withMeta'),
                              style: 'destructive' as const,
                              onPress: confirmMeta,
                          },
                      ]
                    : []),
            ],
        );

    return { confirm, pending: m.isPending };
}
