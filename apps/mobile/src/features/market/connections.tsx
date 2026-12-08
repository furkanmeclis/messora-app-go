import { RNHostView } from '@expo/ui';
import * as WebBrowser from 'expo-web-browser';
import {
    ExternalLink,
    PencilLine,
    Plug,
    RefreshCw,
    Trash2,
    TriangleAlert,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    NativeSheet,
    Pill,
    SheetButton,
    SheetText,
    TextField,
    systemType,
    useFormErrors,
    useToast,
    type PillTone,
} from '@/ui/kit';

import {
    canAddConnection,
    connectBody,
    connectFields,
    isConnecting,
    useCheckConnection,
    useConnections,
    useCreateConnection,
    useRemoveConnection,
    useRenameConnection,
    type Connection,
    type ConnectionField,
    type ConnectionMethod,
    type ConnectionSpec,
} from './api';

const STATUS_TONE: Record<Connection['status'], PillTone> = {
    active: 'success',
    connecting: 'primary',
    pending: 'neutral',
    failing: 'danger',
    removing: 'neutral',
};

/** The keyboard and text handling of a manifest field. */
function fieldInput(f: ConnectionField) {
    switch (f.type) {
        case 'secret':
            return {
                secureTextEntry: true,
                autoCapitalize: 'none' as const,
                autoCorrect: false,
            };
        case 'url':
            return {
                keyboardType: 'url' as const,
                autoCapitalize: 'none' as const,
                autoCorrect: false,
            };
        case 'number':
            return { keyboardType: 'numeric' as const };
        default:
            return { autoCapitalize: 'none' as const, autoCorrect: false };
    }
}

/**
 * The connections (accounts, stores) of an installed integration, as the
 * panel's connections card: connect one with the manifest's fields
 * (approve access at the third party in the browser, or paste the keys),
 * see its status and webhooks, check, rename, remove. Connections that are
 * connecting are polled for a few minutes.
 *
 * Answers the Form's sections and the sheets separately: the sheets are
 * drawn outside the native Form.
 */
export function useExtensionConnections({
    extensionKey,
    name,
    spec,
}: {
    extensionKey: string;
    name: string;
    /** Undefined when the extension connects nowhere or is not installed. */
    spec: ConnectionSpec | undefined;
}): { sections: ReactNode; sheets: ReactNode } {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const [pollSince, setPollSince] = useState(() => Date.now());
    const q = useConnections(extensionKey, pollSince, Boolean(spec));
    const check = useCheckConnection(extensionKey);
    const remove = useRemoveConnection(extensionKey);
    const [connecting, setConnecting] = useState(false);
    const [renaming, setRenaming] = useState<Connection | null>(null);
    const list = q.data ?? [];

    const poll = () => setPollSince(Date.now());

    const approve = async (url: string) => {
        poll();
        try {
            await WebBrowser.openBrowserAsync(url);
        } finally {
            // Back from the third party: look again right away.
            poll();
            void q.refetch();
        }
    };

    const doCheck = (c: Connection) =>
        check.mutate(c.id, {
            onSuccess: () => {
                poll();
                toast.show(t('market.connections.checking'), 'success');
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    const doRemove = (c: Connection) =>
        Alert.alert(
            t('market.connections.removeTitle', { name: c.name }),
            t('market.connections.removeBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('market.connections.remove'),
                    style: 'destructive',
                    onPress: () =>
                        remove.mutate(c.id, {
                            onSuccess: () =>
                                toast.show(
                                    t('market.connections.removed'),
                                    'success',
                                ),
                            onError: (err) =>
                                toast.show(errorMessage(t, err), 'error'),
                        }),
                },
            ],
        );

    if (!spec) return { sections: null, sheets: null };

    const labelOf = (field: string) =>
        spec.fields.find((f) => f.key === field)?.label ?? field;

    const icon = (I: typeof Plug, color = colors.primary) => (
        <I color={color} size={20} />
    );

    const sections = (
        <>
            <FormSection
                testID="extension-connections"
                title={t('market.connections.title')}
                footer={t(
                    spec.multiple
                        ? 'market.connections.hintMultiple'
                        : 'market.connections.hint',
                    { name },
                )}
            >
                {q.isPending ? (
                    <FormItem
                        title={t('market.connections.title')}
                        trailing={<ActivityIndicator color={colors.primary} />}
                    />
                ) : q.isError && !q.data ? (
                    <FormItem
                        testID="connections-error"
                        title={errorMessage(t, q.error)}
                        subtitle={t('common.retry')}
                        tone="destructive"
                        onPress={() => void q.refetch()}
                    />
                ) : list.length === 0 ? (
                    <FormItem title={t('market.connections.empty')} />
                ) : null}
                {!q.isPending && canAddConnection(spec, list) ? (
                    <FormItem
                        testID="connection-add"
                        title={t('market.connections.add')}
                        leading={icon(Plug)}
                        tone="accent"
                        onPress={() => setConnecting(true)}
                    />
                ) : null}
            </FormSection>
            {list.map((c) => (
                <FormSection key={c.id}>
                    <RNHostView matchContents={{ vertical: true }}>
                        <ConnectionSummary
                            connection={c}
                            intl={intl}
                            labelOf={labelOf}
                        />
                    </RNHostView>
                    {c.status === 'pending' && c.authorize_url ? (
                        <FormItem
                            testID="connection-authorize"
                            title={t('market.connections.authorize')}
                            leading={icon(ExternalLink)}
                            tone="accent"
                            onPress={() => void approve(c.authorize_url!)}
                        />
                    ) : null}
                    {c.status !== 'removing' ? (
                        <FormItem
                            testID="connection-check"
                            title={t('market.connections.check')}
                            leading={icon(
                                RefreshCw,
                                c.status === 'pending'
                                    ? colors.textMuted
                                    : colors.primary,
                            )}
                            tone={c.status === 'pending' ? 'default' : 'accent'}
                            onPress={
                                check.isPending || c.status === 'pending'
                                    ? undefined
                                    : () => doCheck(c)
                            }
                        />
                    ) : null}
                    {c.status !== 'removing' ? (
                        <FormItem
                            testID="connection-rename"
                            title={t('market.connections.rename')}
                            leading={icon(PencilLine)}
                            tone="accent"
                            onPress={() => setRenaming(c)}
                        />
                    ) : null}
                    {c.status !== 'removing' ? (
                        <FormItem
                            testID="connection-remove"
                            title={t('market.connections.remove')}
                            leading={icon(Trash2, colors.danger)}
                            tone="destructive"
                            onPress={
                                remove.isPending ? undefined : () => doRemove(c)
                            }
                        />
                    ) : null}
                </FormSection>
            ))}
        </>
    );

    const sheets = (
        <>
            <ConnectSheet
                visible={connecting}
                onClose={() => setConnecting(false)}
                extensionKey={extensionKey}
                spec={spec}
                onCreated={(c) => {
                    setConnecting(false);
                    poll();
                    if (c.authorize_url) void approve(c.authorize_url);
                    else toast.show(t('market.connections.created'), 'success');
                }}
            />
            <RenameSheet
                connection={renaming}
                extensionKey={extensionKey}
                onClose={() => setRenaming(null)}
                onRenamed={() => {
                    setRenaming(null);
                    toast.show(t('market.connections.renamed'), 'success');
                }}
            />
        </>
    );

    return { sections, sheets };
}

/** A connection's name, address, status, problem, health and key hints. */
function ConnectionSummary({
    connection: c,
    intl,
    labelOf,
}: {
    connection: Connection;
    intl: string;
    labelOf: (field: string) => string;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const facts: [string, string][] = [];
    if (c.last_ok_at)
        facts.push([
            t('market.connections.lastOk'),
            formatWhen(c.last_ok_at, intl),
        ]);
    if (c.webhooks)
        facts.push([
            t('market.connections.webhooks'),
            t('market.connections.webhookCounts', {
                processed: c.webhooks.processed,
                failed: c.webhooks.failed,
            }),
        ]);
    if (c.webhooks?.last_received_at)
        facts.push([
            t('market.connections.lastWebhook'),
            formatWhen(c.webhooks.last_received_at, intl),
        ]);
    for (const k of c.credentials)
        if (k.hint) facts.push([labelOf(k.field), `…${k.hint}`]);
    const muted = [systemType.footnote, { color: colors.textMuted }];
    return (
        <View
            testID={`connection-${c.id}`}
            style={{ gap: 6, paddingVertical: 8 }}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: 8,
                }}
            >
                <View style={{ flex: 1, gap: 2 }}>
                    <Text
                        testID="connection-name"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.body,
                            { color: colors.text, fontWeight: '600' },
                        ]}
                    >
                        {c.name}
                    </Text>
                    {c.external_url ? (
                        <Text
                            numberOfLines={1}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={muted}
                        >
                            {c.external_url}
                        </Text>
                    ) : null}
                </View>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                    }}
                >
                    {isConnecting(c) ? (
                        <ActivityIndicator
                            size="small"
                            color={colors.textMuted}
                        />
                    ) : null}
                    <Pill
                        testID="connection-status"
                        tone={STATUS_TONE[c.status]}
                        label={t(
                            `market.connections.status.${c.status}` as MessageKey,
                        )}
                    />
                </View>
            </View>
            {c.status === 'failing' ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 6,
                    }}
                >
                    <View style={{ paddingTop: 1 }}>
                        <TriangleAlert color={colors.danger} size={16} />
                    </View>
                    <Text
                        testID="connection-error"
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.danger, flex: 1 },
                        ]}
                    >
                        {t(
                            `market.connections.errors.${c.error_code || 'remote_error'}` as MessageKey,
                        )}
                        {c.error_message ? ` (${c.error_message})` : ''}
                    </Text>
                </View>
            ) : null}
            {facts.map(([label, value]) => (
                <View key={label} style={{ flexDirection: 'row', gap: 8 }}>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[muted, { flex: 1 }]}
                    >
                        {label}
                    </Text>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[muted, { flex: 1, textAlign: 'right' }]}
                    >
                        {value}
                    </Text>
                </View>
            ))}
        </View>
    );
}

/** The connect form built from the manifest's fields. */
function ConnectSheet({
    visible,
    onClose,
    extensionKey,
    spec,
    onCreated,
}: {
    visible: boolean;
    onClose: () => void;
    extensionKey: string;
    spec: ConnectionSpec;
    onCreated: (c: Connection) => void;
}) {
    const { t } = useI18n();
    const create = useCreateConnection(extensionKey);
    const errors = useFormErrors<string>();
    const oauth = spec.auth === 'oauth2';
    const [method, setMethod] = useState<ConnectionMethod>(
        oauth ? 'oauth2' : 'api_key',
    );
    const [name, setName] = useState('');
    const [values, setValues] = useState<Record<string, string>>(() =>
        Object.fromEntries(
            spec.fields.map((f) => [f.key, f.default ? String(f.default) : '']),
        ),
    );
    const fields = connectFields(spec, method);

    const close = () => {
        create.reset();
        errors.clear();
        onClose();
    };
    const submit = () => {
        if (create.isPending) return;
        create.mutate(connectBody(spec, method, values, name), {
            onSuccess: (c) => {
                errors.clear();
                setName('');
                setValues(
                    Object.fromEntries(
                        spec.fields.map((f) => [
                            f.key,
                            f.default ? String(f.default) : '',
                        ]),
                    ),
                );
                create.reset();
                onCreated(c);
            },
            onError: (err) => {
                const known: Record<string, string> = { name: 'name' };
                for (const f of spec.fields) {
                    known[f.key] = f.key;
                    known[`fields.${f.key}`] = f.key;
                }
                if (errors.fromApi(err, known)) create.reset();
            },
        });
    };

    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            title={t('market.connections.add')}
            icon={Plug}
            size="full"
            testID="connection-sheet"
            error={create.isError ? errorMessage(t, create.error) : null}
            action={{
                testID: 'connection-submit',
                label:
                    method === 'oauth2'
                        ? t('market.connections.continue')
                        : t('market.connections.connect'),
                loading: create.isPending,
                onPress: submit,
            }}
        >
            <SheetText kind="note">
                {method === 'oauth2'
                    ? t('market.connections.oauthHint')
                    : t('market.connections.keysHint')}
            </SheetText>
            {fields.map((f) => (
                <TextField
                    key={`${method}-${f.key}`}
                    testID={`connection-field-${f.key}`}
                    label={f.label}
                    optional={f.optional}
                    hint={f.help}
                    placeholder={f.placeholder}
                    value={values[f.key] ?? ''}
                    onChangeText={(v) =>
                        setValues((prev) => ({ ...prev, [f.key]: v }))
                    }
                    autoComplete="off"
                    {...fieldInput(f)}
                    {...errors.field(f.key)}
                />
            ))}
            <TextField
                testID="connection-name-input"
                label={t('market.connections.name')}
                optional
                value={name}
                onChangeText={setName}
                maxLength={120}
                returnKeyType="done"
                onSubmitEditing={submit}
                {...errors.field('name')}
            />
            {oauth && spec.manual ? (
                <SheetButton
                    plain
                    testID="connection-method-toggle"
                    label={
                        method === 'oauth2'
                            ? t('market.connections.useKeys')
                            : t('market.connections.useOAuth')
                    }
                    onPress={() => {
                        errors.clear();
                        create.reset();
                        setMethod(method === 'oauth2' ? 'api_key' : 'oauth2');
                    }}
                />
            ) : null}
        </NativeSheet>
    );
}

/** A new name for a connection. */
function RenameSheet({
    connection,
    extensionKey,
    onClose,
    onRenamed,
}: {
    connection: Connection | null;
    extensionKey: string;
    onClose: () => void;
    onRenamed: () => void;
}) {
    const { t } = useI18n();
    const rename = useRenameConnection(extensionKey);
    const errors = useFormErrors<'name'>();
    const [name, setName] = useState('');
    const [shown, setShown] = useState<string | null>(null);
    // A new connection to rename starts from its own name.
    if (connection && connection.id !== shown) {
        setShown(connection.id);
        setName(connection.name);
    }

    const close = () => {
        rename.reset();
        errors.clear();
        setShown(null);
        onClose();
    };
    const save = () => {
        if (!connection || rename.isPending) return;
        const n = name.trim();
        if (!errors.check({ name: !n && t('ui.fieldInvalid') })) return;
        rename.mutate(
            { id: connection.id, name: n },
            {
                onSuccess: () => {
                    rename.reset();
                    setShown(null);
                    onRenamed();
                },
                onError: (err) => {
                    if (errors.fromApi(err, ['name'])) rename.reset();
                },
            },
        );
    };

    return (
        <NativeSheet
            visible={connection !== null}
            onClose={close}
            title={t('market.connections.rename')}
            testID="connection-rename-sheet"
            error={rename.isError ? errorMessage(t, rename.error) : null}
            action={{
                testID: 'connection-rename-save',
                label: t('market.connections.save'),
                loading: rename.isPending,
                onPress: save,
            }}
        >
            {connection ? (
                <TextField
                    key={connection.id}
                    testID="connection-rename-input"
                    label={t('market.connections.name')}
                    value={name}
                    onChangeText={setName}
                    maxLength={120}
                    autoFocus
                    selectTextOnFocus
                    returnKeyType="done"
                    onSubmitEditing={save}
                    {...errors.field('name')}
                />
            ) : null}
        </NativeSheet>
    );
}
