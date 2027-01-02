import {
    CalendarClock,
    StickyNote,
    Trash2,
    UserRound,
    X,
} from 'lucide-react-native';
import { useState } from 'react';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useT } from '@/i18n/i18n';
import {
    NativeSheet,
    SheetActions,
    SheetButton,
    SheetInfo,
    SheetSection,
    SheetText,
    TextField,
    useFormErrors,
} from '@/ui/kit';

import { useAddNote } from './api';
import { useFormatDate } from './parts';

/**
 * A new note about a contact. A note not saved yet is still there when the
 * sheet is opened again (a drag down closes it).
 */
export function AddNoteSheet({
    contactId,
    name,
    visible,
    onClose,
    onSaved,
}: {
    contactId: string;
    name: string;
    visible: boolean;
    onClose: () => void;
    onSaved: () => void;
}) {
    const t = useT();
    const [text, setText] = useState('');
    const errors = useFormErrors<'note'>();
    const add = useAddNote(contactId);
    const submit = () => {
        const body = text.trim();
        if (!errors.check({ note: !body && t('contacts.noteMissing') })) return;
        add.mutate(body, {
            onSuccess: () => {
                setText('');
                onSaved();
            },
        });
    };
    return (
        <NativeSheet
            visible={visible}
            onClose={() => {
                add.reset();
                onClose();
            }}
            icon={StickyNote}
            title={t('contacts.addNote')}
            subtitle={t('contacts.noteAbout', { name })}
            testID="note-sheet"
            error={add.isError ? errorMessage(t, add.error) : null}
            action={{
                testID: 'contact-note-save',
                label: t('common.save'),
                loading: add.isPending,
                onPress: submit,
            }}
        >
            <TextField
                testID="contact-note-input"
                label={t('contacts.note')}
                placeholder={t('contacts.notePlaceholder')}
                hint={t('contacts.noteTeamOnly')}
                value={text}
                onChangeText={setText}
                autoFocus
                multiline
                maxLength={5000}
                {...errors.field('note')}
            />
        </NativeSheet>
    );
}

/** A whole note, with who wrote it and when, and deleting it. */
export function NoteSheet({
    note,
    visible,
    onClose,
    onDelete,
}: {
    note: Schemas['Note'] | null;
    visible: boolean;
    onClose: () => void;
    /** Without it the role may only read. */
    onDelete?: (id: string) => void;
}) {
    const t = useT();
    const formatDate = useFormatDate();
    const [asking, setAsking] = useState(false);
    if (!note) return null;
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            icon={StickyNote}
            title={t('contacts.note')}
            testID="note-view"
            footer={
                onDelete ? (
                    asking ? (
                        <>
                            <SheetText kind="note">
                                {t('contacts.deleteNoteConfirm')}
                            </SheetText>
                            <SheetActions>
                                <SheetButton
                                    icon={X}
                                    label={t('common.cancel')}
                                    plain
                                    onPress={() => setAsking(false)}
                                />
                                <SheetButton
                                    testID="note-delete-confirm"
                                    icon={Trash2}
                                    label={t('common.delete')}
                                    destructive
                                    onPress={() => onDelete(note.id)}
                                />
                            </SheetActions>
                        </>
                    ) : (
                        <SheetButton
                            testID="note-delete"
                            icon={Trash2}
                            label={t('contacts.deleteNote')}
                            plain
                            fit
                            destructive
                            onPress={() => setAsking(true)}
                        />
                    )
                ) : undefined
            }
        >
            <SheetSection padded>
                <SheetText>{note.body}</SheetText>
            </SheetSection>
            <SheetSection>
                <SheetInfo
                    icon={UserRound}
                    label={t('contacts.noteWrittenBy')}
                    value={note.author_name}
                />
                <SheetInfo
                    icon={CalendarClock}
                    label={t('contacts.noteWrittenAt')}
                    value={formatDate(note.created_at, true)}
                />
            </SheetSection>
        </NativeSheet>
    );
}
