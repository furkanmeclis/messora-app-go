import { ChevronLeft, Images, LayoutTemplate } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { unwrap, type Schemas } from '@/api/client';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import {
    Banner,
    Button,
    EmptyState,
    IconButton,
    ListRow,
    LoadingState,
    Sheet,
    Text,
    TextField,
} from '@/ui';
import { LibraryPicker } from '@/features/library/picker';
import type { Workspace } from '@/workspace/workspaces';

import { useTemplates } from './api';
import { libraryAssetUrl, type Headers } from './media';
import {
    emptyValues,
    metaComponents,
    missingSlots,
    templateParams,
    templatePreview,
    type TemplateValues,
} from './template-params';
import { definitionView, TemplateMessage } from './template-view';
import { slotsOf } from './templates';

export type TemplateChoice = {
    name: string;
    language: string;
    params?: Schemas['CampaignParams'];
    /** The same values as Meta components (POST /messages). */
    components: Record<string, unknown>[];
    preview: string;
};

/**
 * Picks an approved template of the conversation's WhatsApp account, asks
 * for its values and shows it as the customer will see it.
 */
export function TemplateSheet({
    visible,
    onClose,
    accountId,
    ws,
    headers,
    onSend,
    initialTemplateId,
}: {
    visible: boolean;
    onClose: () => void;
    accountId: string | undefined;
    ws: Workspace;
    headers?: Headers;
    onSend: (choice: TemplateChoice) => void;
    initialTemplateId?: string;
}) {
    const { t } = useI18n();
    const { spacing, colors } = useTheme();
    const templates = useTemplates(visible ? accountId : undefined);
    const [pickedId, setPickedId] = useState<string | null>(null);
    const [q, setQ] = useState('');
    const [values, setValues] = useState<TemplateValues>(emptyValues);
    const [picking, setPicking] = useState(false);
    const [sending, setSending] = useState(false);
    const { api } = useApi();
    const chosenId = pickedId ?? initialTemplateId ?? null;
    const template = templates.data?.find((x) => x.id === chosenId) ?? null;
    const slots = useMemo(
        () => (template ? slotsOf(template) : null),
        [template],
    );
    const list = (templates.data ?? []).filter(
        (x) =>
            !q.trim() ||
            x.name.toLowerCase().includes(q.trim().toLowerCase()) ||
            x.language.toLowerCase().startsWith(q.trim().toLowerCase()),
    );
    const close = () => {
        setPickedId(null);
        setValues(emptyValues());
        setQ('');
        onClose();
    };
    const missing = slots ? missingSlots(slots, values) : [];
    const field = (group: 'header' | 'body', name: string, label: string) => (
        <TextField
            key={`${group}.${name}`}
            label={label}
            value={values[group][name] ?? ''}
            onChangeText={(text) =>
                setValues((v) => ({
                    ...v,
                    [group]: { ...v[group], [name]: text },
                }))
            }
        />
    );

    return (
        <Sheet
            visible={visible}
            onClose={close}
            title={template ? template.name : t('inbox.template.pick')}
        >
            <View style={{ paddingHorizontal: spacing.md, gap: spacing.md }}>
                {!template ? (
                    <>
                        <TextField
                            label={t('inbox.template.search')}
                            value={q}
                            onChangeText={setQ}
                            autoCorrect={false}
                            autoCapitalize="none"
                        />
                        {templates.isPending ? (
                            <LoadingState />
                        ) : list.length === 0 ? (
                            <EmptyState
                                icon={LayoutTemplate}
                                title={t('inbox.template.none')}
                            />
                        ) : (
                            list.map((x) => (
                                <ListRow
                                    key={x.id}
                                    testID="template-option"
                                    title={x.name}
                                    subtitle={`${x.language} · ${x.category}`}
                                    leading={
                                        <LayoutTemplate
                                            size={20}
                                            color={colors.primary}
                                        />
                                    }
                                    chevron
                                    onPress={() => {
                                        setPickedId(x.id);
                                        setValues(emptyValues());
                                    }}
                                />
                            ))
                        )}
                    </>
                ) : (
                    <>
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                            }}
                        >
                            <IconButton
                                icon={ChevronLeft}
                                label={t('common.back')}
                                onPress={() => setPickedId(null)}
                            />
                            <Text variant="caption" color="textMuted">
                                {template.language} · {template.category}
                            </Text>
                        </View>
                        {slots?.mediaHeader && !slots.headerMediaKind ? (
                            <Banner
                                tone="warning"
                                title={t('inbox.template.mediaHeader')}
                            />
                        ) : null}
                        {slots?.headerMediaKind ? (
                            <View style={{ gap: spacing.xs }}>
                                <Text variant="overline" color="textMuted">
                                    {t('inbox.template.headerFile')}
                                </Text>
                                <Button
                                    testID="template-header-media"
                                    variant="secondary"
                                    icon={Images}
                                    label={
                                        values.headerMedia?.name ??
                                        t('inbox.template.pickHeaderFile')
                                    }
                                    accessibilityHint={t(
                                        'inbox.template.pickHeaderHint',
                                    )}
                                    onPress={() => setPicking(true)}
                                />
                            </View>
                        ) : null}
                        {slots &&
                        (slots.header.length ||
                            slots.body.length ||
                            slots.urlButtons.length) ? (
                            <Text variant="overline" color="textMuted">
                                {t('inbox.template.variables')}
                            </Text>
                        ) : null}
                        {slots?.header.map((k) =>
                            field(
                                'header',
                                k,
                                t('inbox.template.header', { name: k }),
                            ),
                        )}
                        {slots?.body.map((k) =>
                            field(
                                'body',
                                k,
                                t('inbox.template.variable', { name: k }),
                            ),
                        )}
                        {slots?.urlButtons.map((i) => (
                            <TextField
                                key={`b${i}`}
                                label={t('inbox.template.button', {
                                    index: i + 1,
                                })}
                                value={values.buttons[i] ?? ''}
                                autoCapitalize="none"
                                onChangeText={(text) =>
                                    setValues((v) => ({
                                        ...v,
                                        buttons: { ...v.buttons, [i]: text },
                                    }))
                                }
                            />
                        ))}
                        <Text variant="overline" color="textMuted">
                            {t('inbox.template.preview')}
                        </Text>
                        <View
                            style={{
                                alignSelf: 'flex-end',
                                maxWidth: '92%',
                            }}
                        >
                            <TemplateMessage
                                v={{
                                    ...definitionView(template, values),
                                    ...(values.headerMedia
                                        ? {
                                              mediaSrc: libraryAssetUrl(
                                                  ws,
                                                  values.headerMedia.assetId,
                                              ),
                                              mediaName:
                                                  values.headerMedia.name,
                                          }
                                        : {}),
                                }}
                                ws={ws}
                                headers={headers}
                                compact
                            />
                        </View>
                        <Button
                            testID="template-send"
                            label={t('inbox.template.send')}
                            block
                            size="lg"
                            loading={sending}
                            disabled={
                                missing.length > 0 ||
                                Boolean(
                                    slots?.mediaHeader &&
                                    !slots.headerMediaKind,
                                )
                            }
                            onPress={async () => {
                                let v = values;
                                if (v.headerMedia && !v.headerMedia.link) {
                                    // POST /messages takes Meta's raw
                                    // components: a short-lived link to the
                                    // library file. Replies use params.
                                    setSending(true);
                                    const link = await headerLink(
                                        api,
                                        v.headerMedia.assetId,
                                    );
                                    setSending(false);
                                    if (link)
                                        v = {
                                            ...v,
                                            headerMedia: {
                                                ...v.headerMedia,
                                                link,
                                            },
                                        };
                                }
                                onSend({
                                    name: template.name,
                                    language: template.language,
                                    params: templateParams(template, v),
                                    components: metaComponents(template, v),
                                    preview: templatePreview(template, v),
                                });
                                close();
                            }}
                        />
                    </>
                )}
            </View>
            {slots?.headerMediaKind ? (
                <LibraryPicker
                    visible={picking}
                    onClose={() => setPicking(false)}
                    kinds={[slots.headerMediaKind]}
                    title={t('inbox.template.pickHeaderFile')}
                    onPick={(asset) => {
                        const type = slots.headerMediaKind!;
                        if (asset.kind !== type) return;
                        setValues((v) => ({
                            ...v,
                            headerMedia: {
                                type,
                                assetId: asset.id,
                                name: asset.name,
                            },
                        }));
                    }}
                />
            ) : null}
        </Sheet>
    );
}

/** A one-hour public link to a library file, or undefined on failure. */
async function headerLink(
    api: ReturnType<typeof useApi>['api'],
    assetId: string,
): Promise<string | undefined> {
    try {
        const res = await unwrap(
            api.POST('/library/assets/{assetId}/link', {
                params: { path: { assetId } },
                body: { expires_in_seconds: 3600 },
            }),
        );
        return res.data.url;
    } catch {
        return undefined;
    }
}
