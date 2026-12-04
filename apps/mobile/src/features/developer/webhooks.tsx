import { Lock, Plus, Webhook } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planHas } from '@/features/gates/gates';
import { LockedFeature } from '@/features/gates/locked';
import { useT } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import {
    FieldFrame,
    Cell,
    MAX_FONT_SCALE,
    NativeList,
    NativeSheet,
    Pill,
    TextField,
    Notice,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
    useFormErrors,
    useToast,
} from '@/ui/kit';
import { errorMessage } from '@/api/error-message';

import {
    checkWebhookUrl,
    endpointPatch,
    eventGroupOf,
    eventGroups,
    useCreateEndpoint,
    useEndpoints,
    useEventTypes,
    useUpdateEndpoint,
    type EndpointDraft,
    type WebhookEndpoint,
} from './api';
import { SheetScopeGroup } from './api-keys';
import { LinkButton, SecretSheet, SheetHeading } from './parts';

export type EndpointState = 'active' | 'inactive' | 'disabled';

export function endpointState(e: WebhookEndpoint): EndpointState {
    if (e.disabled_at) return 'disabled';
    return e.active ? 'active' : 'inactive';
}

/** The endpoint state's name ("Active", "Disabled"). */
export function useEndpointStateLabel() {
    const t = useT();
    return (e: WebhookEndpoint) => {
        const s = endpointState(e);
        return s === 'active'
            ? t('developer.webhooks.statusActive')
            : s === 'disabled'
              ? t('developer.webhooks.statusDisabled')
              : t('developer.webhooks.statusInactive');
    };
}

export function EndpointStatusBadge({ e }: { e: WebhookEndpoint }) {
    const label = useEndpointStateLabel();
    const s = endpointState(e);
    return (
        <Pill
            tone={
                s === 'active'
                    ? 'success'
                    : s === 'disabled'
                      ? 'danger'
                      : 'neutral'
            }
            label={label(e)}
        />
    );
}

function HeaderNote({ text }: { text: string }) {
    const { colors, spacing } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.subhead,
                {
                    color: colors.textMuted,
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.sm,
                },
            ]}
        >
            {text}
        </Text>
    );
}

/**
 * The webhook endpoints with their state; picking one opens its detail
 * (pushed on phones, beside the list on tablets). Without the webhooks
 * feature, existing endpoints stay visible and can be removed.
 */
export function WebhooksSection({
    selectedId,
    onSelect,
}: {
    selectedId?: string;
    onSelect: (e: WebhookEndpoint) => void;
}) {
    const t = useT();
    const me = useMe();
    const { colors } = useTheme();
    const list = useEndpoints();
    const [adding, setAdding] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const locked = !planHas(me.data, 'webhooks');
    if (locked && list.data && list.data.length === 0)
        return <LockedFeature feature="webhooks" compact />;
    const header = (
        <View style={{ paddingBottom: 8 }}>
            <HeaderNote text={t('developer.webhooks.description')} />
            {locked ? (
                <SheetRow
                    testID="existing-locked"
                    title={t('gates.locked')}
                    subtitle={t('developer.existingLocked')}
                    leading={<Lock color={colors.textMuted} size={18} />}
                />
            ) : (
                <SheetRow
                    testID="webhook-add"
                    title={t('developer.webhooks.add')}
                    leading={<Plus color={colors.primary} size={20} />}
                    onPress={() => setAdding(true)}
                />
            )}
        </View>
    );
    return (
        <View testID="webhooks" style={{ flex: 1 }}>
            <NativeList
                query={list}
                data={list.data ?? []}
                keyExtractor={(e) => e.id}
                header={header}
                extraData={selectedId}
                empty={{
                    icon: Webhook,
                    title: t('developer.webhooks.empty'),
                    body: t('developer.webhooks.emptyHint'),
                }}
                renderItem={({ item: e }) => (
                    <Cell
                        testID={`webhook-${e.id}`}
                        title={e.description || e.url}
                        subtitle={`${e.description ? `${e.url} · ` : ''}${t(
                            'developer.webhooks.eventsCount',
                            { count: e.event_types.length },
                        )}`}
                        accessories={<EndpointStatusBadge e={e} />}
                        selected={e.id === selectedId}
                        onPress={() => onSelect(e)}
                    />
                )}
            />
            <EndpointEditor
                visible={adding}
                onClose={() => setAdding(false)}
                onCreated={(s) => {
                    setAdding(false);
                    setSecret(s);
                }}
            />
            <SecretSheet
                secret={secret}
                title={t('developer.webhooks.createdTitle')}
                body={t('developer.webhooks.secretBody')}
                onClose={() => setSecret(null)}
            />
        </View>
    );
}

const empty: EndpointDraft = {
    url: '',
    description: '',
    events: [],
    active: true,
};

/**
 * Adds an endpoint or edits one: the URL (checked as on the web), a
 * description, the events by group and whether it is active.
 */
export function EndpointEditor({
    visible,
    onClose,
    endpoint,
    onCreated,
}: {
    visible: boolean;
    onClose: () => void;
    /** Editing this endpoint; otherwise adding one. */
    endpoint?: WebhookEndpoint;
    onCreated?: (secret: string) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { colors } = useTheme();
    const types = useEventTypes(visible);
    const initial: EndpointDraft = endpoint
        ? {
              url: endpoint.url,
              description: endpoint.description,
              events: [...endpoint.event_types],
              active: endpoint.active,
          }
        : empty;
    const [draft, setDraft] = useState<EndpointDraft>(initial);
    const [shownFor, setShownFor] = useState<string | undefined>(endpoint?.id);
    const errors = useFormErrors<'url' | 'events'>();
    // A different endpoint (or a fresh add) starts from its own values.
    if (shownFor !== endpoint?.id) {
        setShownFor(endpoint?.id);
        setDraft(initial);
    }
    const create = useCreateEndpoint();
    const update = useUpdateEndpoint(endpoint?.id ?? '-');
    const failure = create.error ?? update.error;
    const urlProblem = checkWebhookUrl(draft.url);
    const insecure = /^http:\/\//i.test(draft.url.trim());
    const grouped = useMemo(() => {
        const all = types.data ?? [];
        return eventGroups
            .map((g) => ({
                group: g,
                items: all.filter((e) => eventGroupOf(e.type) === g),
            }))
            .filter((g) => g.items.length > 0);
    }, [types.data]);
    const allTypes = (types.data ?? []).map((e) => e.type as string);
    const toggle = (type: string) => {
        errors.clear('events');
        setDraft((d) => ({
            ...d,
            events: d.events.includes(type)
                ? d.events.filter((x) => x !== type)
                : [...d.events, type],
        }));
    };
    const close = () => {
        errors.clear();
        create.reset();
        update.reset();
        if (!endpoint) setDraft(empty);
        onClose();
    };
    const submit = () => {
        const ok = errors.check({
            url:
                urlProblem &&
                t(`developer.webhooks.urlErrors.${urlProblem}` as MessageKey),
            events:
                draft.events.length === 0 &&
                t('developer.webhooks.noneSelected'),
        });
        if (!ok) return;
        if (endpoint) {
            const patch = endpointPatch(endpoint, draft);
            if (!patch) {
                close();
                return;
            }
            update.mutate(patch, {
                onSuccess: () => {
                    toast.show(t('developer.webhooks.saved'), 'success');
                    close();
                },
            });
        } else {
            create.mutate(draft, {
                onSuccess: (data) => {
                    setDraft(empty);
                    onCreated?.(data.secret);
                },
            });
        }
    };
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            size="full"
            title={
                endpoint
                    ? t('developer.webhooks.editTitle')
                    : t('developer.webhooks.addTitle')
            }
            testID="webhook-form"
            error={failure ? errorMessage(t, failure) : null}
            action={{
                testID: 'webhook-submit',
                label: endpoint ? t('common.save') : t('common.add'),
                loading: create.isPending || update.isPending,
                onPress: submit,
            }}
        >
            <>
                <TextField
                    label={t('developer.webhooks.url')}
                    placeholder={t('developer.webhooks.urlPlaceholder')}
                    hint={t('developer.webhooks.urlHint')}
                    value={draft.url}
                    onChangeText={(url) => setDraft((d) => ({ ...d, url }))}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    testID="webhook-url"
                    {...errors.field('url')}
                />
                {insecure ? (
                    <Notice
                        tone="warning"
                        title={t('developer.webhooks.insecure')}
                    />
                ) : null}
                <TextField
                    label={t('developer.webhooks.descriptionLabel')}
                    placeholder={t('developer.webhooks.descriptionPlaceholder')}
                    value={draft.description}
                    onChangeText={(description) =>
                        setDraft((d) => ({ ...d, description }))
                    }
                    maxLength={500}
                    testID="webhook-description"
                />
                <FieldFrame
                    errorTestID="webhook-events-error"
                    {...errors.field('events')}
                >
                    <SheetHeading
                        right={
                            <LinkButton
                                label={t('developer.webhooks.selectAll')}
                                onPress={() => {
                                    errors.clear('events');
                                    setDraft((d) => ({
                                        ...d,
                                        events:
                                            d.events.length === allTypes.length
                                                ? []
                                                : allTypes,
                                    }));
                                }}
                            />
                        }
                    >
                        {`${t('developer.webhooks.events')} · ${t(
                            'developer.webhooks.eventsCount',
                            { count: draft.events.length },
                        )}`}
                    </SheetHeading>
                </FieldFrame>
                {types.isPending ? (
                    <ActivityIndicator color={colors.primary} />
                ) : null}
                {grouped.map((g) => (
                    <SheetScopeGroup
                        key={g.group}
                        title={t(`developer.webhooks.groups.${g.group}`)}
                        items={g.items.map((e) => ({ key: e.type }))}
                        selected={draft.events}
                        onToggle={toggle}
                        testPrefix="event"
                    />
                ))}
                <SheetSection>
                    <SheetRow
                        title={t('developer.webhooks.active')}
                        subtitle={t('developer.webhooks.activeHint')}
                        trailing={
                            <Switch
                                testID="webhook-active"
                                accessibilityLabel={t(
                                    'developer.webhooks.active',
                                )}
                                value={draft.active}
                                onValueChange={(active) =>
                                    setDraft((d) => ({ ...d, active }))
                                }
                                trackColor={{ true: colors.primary }}
                            />
                        }
                    />
                </SheetSection>
            </>
        </NativeSheet>
    );
}

/** Shown while the hub has no section for this member. */
export function NoWebhookSelected() {
    const t = useT();
    return (
        <StateView kind="empty" icon={Webhook} title={t('states.selectItem')} />
    );
}
