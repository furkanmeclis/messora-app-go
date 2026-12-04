import {
    Camera,
    FileText,
    ImagePlus,
    Paperclip,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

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
import {
    BoxRow,
    BoxRows,
    MAX_FONT_SCALE,
    SheetIcon,
    SheetRow,
    systemType,
    useToast,
} from '@/ui/kit';

import {
    attachmentUrl,
    fitsLimits,
    uploadSupportAttachment,
    useSupportOptions,
    type SupportAttachment,
} from './api';
import { IconTap } from './parts';

/**
 * Picks and uploads files for a ticket, a reply or feedback: each one is
 * uploaded as soon as it is picked, within the platform's limits.
 */
export function useAttachmentUpload({
    value,
    onChange,
    max,
}: {
    value: SupportAttachment[];
    onChange: (next: SupportAttachment[]) => void;
    max?: number;
}) {
    const t = useT();
    const toast = useToast();
    const { ws } = useApi();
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
    const remove = (id: string) => onChange(value.filter((x) => x.id !== id));
    return { add, remove, busy, limit };
}

/** The picked files as removable chips (forms and the reply composer). */
export function AttachmentChips({
    value,
    onRemove,
}: {
    value: SupportAttachment[];
    onRemove: (id: string) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    if (value.length === 0) return null;
    return (
        <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}
        >
            {value.map((a) => (
                <View
                    key={a.id}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        maxWidth: '100%',
                        paddingLeft: spacing.md,
                        borderRadius: 18,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <Paperclip color={colors.textMuted} size={14} />
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            {
                                color: colors.text,
                                marginLeft: 6,
                                flexShrink: 1,
                            },
                        ]}
                    >
                        {a.filename}
                    </Text>
                    <Pressable
                        role="button"
                        accessibilityLabel={t('support.attach.remove', {
                            name: a.filename,
                        })}
                        hitSlop={6}
                        onPress={() => onRemove(a.id)}
                        style={{
                            width: 36,
                            height: 36,
                            alignItems: 'center',
                            justifyContent: 'center',
                        }}
                    >
                        <X color={colors.textMuted} size={16} />
                    </Pressable>
                </View>
            ))}
        </View>
    );
}

/**
 * Screenshots and files for a ticket or feedback: the picker buttons
 * (photos, camera, files) and the uploaded files.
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
    const { colors, spacing } = useTheme();
    const up = useAttachmentUpload({ value, onChange, max });
    return (
        <View style={{ gap: spacing.xs }} testID="support-attachments">
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xxs,
                }}
            >
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.footnote,
                        { color: colors.textMuted, flex: 1 },
                    ]}
                >
                    {t('support.attach.title')}
                </Text>
                {up.busy ? <ActivityIndicator color={colors.primary} /> : null}
                <IconTap
                    testID="attach-photos"
                    icon={ImagePlus}
                    label={t('support.attach.screenshot')}
                    disabled={up.busy}
                    onPress={() => void up.add('photos')}
                />
                <IconTap
                    icon={Camera}
                    label={t('library.fromCamera')}
                    disabled={up.busy}
                    onPress={() => void up.add('camera')}
                />
                <IconTap
                    icon={FileText}
                    label={t('library.fromFiles')}
                    disabled={up.busy}
                    onPress={() => void up.add('files')}
                />
            </View>
            {value.length === 0 ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.footnote, { color: colors.textMuted }]}
                >
                    {t('support.attach.hint')}
                </Text>
            ) : (
                <AttachmentChips value={value} onRemove={up.remove} />
            )}
        </View>
    );
}

/**
 * The same as rows with words, for a form: a photo, the camera, a file, and
 * what is attached already.
 */
export function AttachmentRows({
    value,
    onChange,
}: {
    value: SupportAttachment[];
    onChange: (next: SupportAttachment[]) => void;
}) {
    const t = useT();
    const { colors } = useTheme();
    const up = useAttachmentUpload({ value, onChange });
    const sources: [FileSource, LucideIcon, string][] = [
        ['photos', ImagePlus, t('support.attach.screenshot')],
        ['camera', Camera, t('library.fromCamera')],
        ['files', FileText, t('library.fromFiles')],
    ];
    return (
        <BoxRows>
            {value.map((a) => (
                <BoxRow
                    key={a.id}
                    leading={<SheetIcon icon={Paperclip} tone="success" />}
                    title={a.filename}
                    trailing={
                        <IconTap
                            icon={X}
                            label={t('support.attach.remove', {
                                name: a.filename,
                            })}
                            onPress={() => up.remove(a.id)}
                        />
                    }
                />
            ))}
            {value.length < up.limit
                ? sources.map(([source, icon, label]) => (
                      <SheetRow
                          key={source}
                          testID={`attach-${source}`}
                          icon={icon}
                          title={label}
                          disabled={up.busy}
                          trailing={
                              up.busy ? (
                                  <ActivityIndicator color={colors.primary} />
                              ) : undefined
                          }
                          onPress={() => void up.add(source)}
                      />
                  ))
                : null}
        </BoxRows>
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
