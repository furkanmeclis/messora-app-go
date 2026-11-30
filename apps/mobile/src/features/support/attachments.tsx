import { Camera, FileText, ImagePlus, Paperclip, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import {
    DocumentMedia,
    ImageMedia,
    useAuthHeaders,
} from '@/features/inbox/media';
import { pickLocalFile, type FileSource } from '@/features/library/pick-file';
import { useI18n, useT } from '@/i18n/i18n';
import { IconButton, Text, useToast } from '@/ui';

import {
    attachmentUrl,
    fitsLimits,
    uploadSupportAttachment,
    useSupportOptions,
    type SupportAttachment,
} from './api';

/**
 * Screenshots and files for a ticket, a reply or feedback: each one is
 * uploaded as soon as it is picked, within the platform's limits.
 */
export function AttachmentPicker({
    value,
    onChange,
    max,
}: {
    value: SupportAttachment[];
    onChange: (next: SupportAttachment[]) => void;
    /** Overrides the platform's files per message (feedback takes 3). */
    max?: number;
}) {
    const t = useT();
    const toast = useToast();
    const { ws } = useApi();
    const { colors, spacing, radius } = useTheme();
    const options = useSupportOptions();
    const limits = options.data?.attachments;
    const limit = Math.min(max ?? 10, limits?.max_files ?? 10);
    const [busy, setBusy] = useState(false);

    const add = async (source: FileSource) => {
        if (value.length >= limit) {
            toast.show(t('support.attach.tooMany', { count: limit }), 'error');
            return;
        }
        const res = await pickLocalFile(source, {
            images: true,
            videos: false,
        });
        if (res.kind === 'denied') {
            toast.show(t('library.permissionCamera'), 'error');
            return;
        }
        if (res.kind !== 'file') return;
        const fit = fitsLimits({ mimeType: res.file.mimeType }, limits);
        if (fit !== 'ok') {
            toast.show(t('support.attach.typeNotAllowed'), 'error');
            return;
        }
        setBusy(true);
        try {
            const a = await uploadSupportAttachment(ws, res.file);
            onChange([...value, a]);
        } catch (err) {
            toast.show(errorMessage(t, err), 'error');
        } finally {
            setBusy(false);
        }
    };

    return (
        <View style={{ gap: spacing.xs }} testID="support-attachments">
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xxs,
                }}
            >
                <Paperclip color={colors.textMuted} size={16} />
                <Text variant="label" style={{ flex: 1 }}>
                    {t('support.attach.title')}
                </Text>
                {busy ? <ActivityIndicator color={colors.primary} /> : null}
                <IconButton
                    testID="attach-photos"
                    icon={ImagePlus}
                    label={t('support.attach.screenshot')}
                    disabled={busy}
                    onPress={() => void add('photos')}
                />
                <IconButton
                    icon={Camera}
                    label={t('library.fromCamera')}
                    disabled={busy}
                    onPress={() => void add('camera')}
                />
                <IconButton
                    icon={FileText}
                    label={t('library.fromFiles')}
                    disabled={busy}
                    onPress={() => void add('files')}
                />
            </View>
            {value.length === 0 ? (
                <Text variant="caption" color="textMuted">
                    {t('support.attach.hint')}
                </Text>
            ) : (
                value.map((a) => (
                    <View
                        key={a.id}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: spacing.sm,
                            paddingLeft: spacing.md,
                            borderRadius: radius.lg,
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        <Text numberOfLines={1} style={{ flex: 1 }}>
                            {a.filename}
                        </Text>
                        <IconButton
                            icon={X}
                            label={t('support.attach.remove', {
                                name: a.filename,
                            })}
                            onPress={() =>
                                onChange(value.filter((x) => x.id !== a.id))
                            }
                        />
                    </View>
                ))
            )}
        </View>
    );
}

/** The files of a ticket or message: images inline, others to share. */
export function AttachmentList({ items }: { items: SupportAttachment[] }) {
    const { ws } = useApi();
    const { intl } = useI18n();
    const headers = useAuthHeaders(ws);
    const { spacing } = useTheme();
    if (items.length === 0) return null;
    return (
        <View
            style={{ gap: spacing.xs, flexDirection: 'row', flexWrap: 'wrap' }}
        >
            {items.map((a) =>
                a.content_type.startsWith('image/') ? (
                    <ImageMedia
                        key={a.id}
                        uri={attachmentUrl(ws, a.id)}
                        ws={ws}
                        headers={headers}
                        label={a.filename}
                        width={200}
                    />
                ) : (
                    <DocumentMedia
                        key={a.id}
                        uri={attachmentUrl(ws, a.id)}
                        ws={ws}
                        headers={headers}
                        filename={a.filename}
                        mimeType={a.content_type}
                        size={a.size_bytes}
                        intl={intl}
                    />
                ),
            )}
        </View>
    );
}
