import { Stack } from 'expo-router';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import {
    Form,
    FormItem,
    FormNotice,
    FormSection,
    FormSwitch,
    NativeSheet,
    ScrollBody,
    SheetButton,
    StateView,
    TextField,
    useConfirm,
    useToast,
} from '@/ui/kit';

import { useChangePersonal, usePersonal, type PersonalChange } from './api';

type Editing = { id?: string; text: string };

/** What Ora remembers of the member, and whether it greets them. */
export function PersonalScreen() {
    const { t, intl } = useI18n();
    const { zone } = useTimeZone();
    const confirm = useConfirm();
    const toast = useToast();
    const personal = usePersonal();
    const change = useChangePersonal();
    const [editing, setEditing] = useState<Editing | null>(null);
    const p = personal.data;
    const act = (c: PersonalChange, done?: () => void) =>
        change.mutate(c, {
            onSuccess: () => {
                toast.show(t('routines.saved'), 'success');
                done?.();
            },
            onError: (e) => {
                // The sheet shows its own.
                if (c.do !== 'add' && c.do !== 'edit')
                    toast.show(errorMessage(t, e), 'error');
            },
        });
    // A switch shows its new place at once.
    const now =
        change.isPending && change.variables.do === 'set'
            ? { ...p, ...change.variables.body }
            : p;
    const clear = async () => {
        const sure = await confirm({
            title: t('routines.personal.clearTitle'),
            body: t('routines.personal.clearBody'),
            confirmLabel: t('routines.personal.clear'),
            deletes: true,
        });
        if (sure) act({ do: 'clear' });
    };
    /** Where a preference comes from; an older server does not say. */
    const cameFrom = (m: {
        id: string;
        source?: string;
        created_at?: string;
    }): string | undefined => {
        const key =
            m.source === 'chat'
                ? 'routines.personal.fromChat'
                : m.source === 'member'
                  ? 'routines.personal.fromYou'
                  : null;
        return key && m.created_at
            ? t(key, {
                  when: formatIn(m.created_at, zone, intl, {
                      dateStyle: 'medium',
                  }),
              })
            : undefined;
    };
    const close = () => {
        change.reset();
        setEditing(null);
    };
    const text = editing?.text.trim() ?? '';
    return (
        <>
            <Stack.Screen options={{ title: t('routines.personal.title') }} />
            {!p || !now ? (
                <ScrollBody grouped>
                    <StateView
                        {...(personal.isError
                            ? {
                                  kind: 'error' as const,
                                  onRetry: () => void personal.refetch(),
                              }
                            : { kind: 'loading' as const })}
                    />
                </ScrollBody>
            ) : (
                <Form testID="ora-settings">
                    <FormNotice
                        testID="ora-settings-private"
                        title={t('routines.personal.private')}
                    />
                    <FormSection
                        title={t('routines.personal.memory')}
                        footer={t('routines.personal.memoryHint')}
                    >
                        <FormSwitch
                            testID="ora-memory"
                            label={t('routines.personal.memoryOn')}
                            value={now.memory === true}
                            disabled={change.isPending}
                            onValueChange={(memory) =>
                                act({ do: 'set', body: { memory } })
                            }
                        />
                    </FormSection>
                    {p.memory || p.memories.length > 0 ? (
                        <FormSection title={t('routines.personal.list')}>
                            {p.memories.length === 0 ? (
                                <FormItem title={t('routines.personal.none')} />
                            ) : null}
                            {p.memories.map((m) => (
                                <FormItem
                                    key={m.id}
                                    testID={`memory-${m.id}`}
                                    title={m.text}
                                    subtitle={cameFrom(m)}
                                    chevron
                                    onPress={() =>
                                        setEditing({ id: m.id, text: m.text })
                                    }
                                />
                            ))}
                            {p.memory ? (
                                <FormItem
                                    testID="memory-add"
                                    tone="accent"
                                    title={t('routines.personal.add')}
                                    onPress={() => setEditing({ text: '' })}
                                />
                            ) : null}
                            {p.memories.length > 0 ? (
                                <FormItem
                                    testID="memory-clear"
                                    tone="destructive"
                                    title={t('routines.personal.clear')}
                                    onPress={() => void clear()}
                                />
                            ) : null}
                        </FormSection>
                    ) : null}
                    <FormSection
                        title={t('routines.personal.greeting')}
                        footer={t('routines.personal.greetingHint')}
                    >
                        <FormSwitch
                            testID="ora-greeting"
                            label={t('routines.personal.greetingOn')}
                            value={now.greeting === true}
                            disabled={change.isPending}
                            onValueChange={(greeting) =>
                                act({ do: 'set', body: { greeting } })
                            }
                        />
                    </FormSection>
                </Form>
            )}
            {editing ? (
                <NativeSheet
                    testID="memory-sheet"
                    visible
                    onClose={close}
                    title={t(
                        editing.id
                            ? 'routines.personal.edit'
                            : 'routines.personal.add',
                    )}
                    icon={editing.id ? Pencil : Plus}
                    error={
                        change.isError ? errorMessage(t, change.error) : null
                    }
                    action={{
                        testID: 'memory-save',
                        label: t('common.save'),
                        loading: change.isPending,
                        disabled: !text,
                        onPress: () =>
                            act(
                                editing.id
                                    ? { do: 'edit', id: editing.id, text }
                                    : { do: 'add', text },
                                close,
                            ),
                    }}
                >
                    <TextField
                        testID="memory-text"
                        label={t('routines.personal.text')}
                        value={editing.text}
                        onChangeText={(x) =>
                            setEditing({ ...editing, text: x })
                        }
                        maxLength={300}
                        multiline
                    />
                    {editing.id ? (
                        <SheetButton
                            testID="memory-delete"
                            plain
                            fit
                            destructive
                            icon={Trash2}
                            label={t('common.delete')}
                            disabled={change.isPending}
                            onPress={() =>
                                act({ do: 'forget', id: editing.id! }, close)
                            }
                        />
                    ) : null}
                </NativeSheet>
            ) : null}
        </>
    );
}
