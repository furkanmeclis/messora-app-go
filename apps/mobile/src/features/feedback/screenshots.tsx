import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import { Camera, ClipboardPaste, ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { ImageMedia, useAuthHeaders } from '@/features/inbox/media';
import { pickLocalFile, type FileSource } from '@/features/library/pick-file';
import type { LocalFile } from '@/features/library/api';
import {
    attachmentUrl,
    uploadSupportAttachment,
    type SupportAttachment,
} from '@/features/support/api';
import { IconTap } from '@/features/support/parts';
import { useT } from '@/i18n/i18n';
import { SheetText } from '@/ui/kit';

/** The picture on the clipboard as a file, or null without one. */
async function pasted(): Promise<LocalFile | null> {
    if (!(await Clipboard.hasImageAsync())) return null;
    const image = await Clipboard.getImageAsync({ format: 'png' });
    const base64 = image?.data.split(',')[1];
    if (!base64) return null;
    const filename = `screenshot-${Date.now()}.png`;
    const file = new File(Paths.cache, filename);
    file.write(base64, { encoding: 'base64' });
    return { uri: file.uri, filename, mimeType: 'image/png' };
}

/**
 * Screenshots of a form: from the photos, the camera or the clipboard, each
 * shown before it is sent and removable.
 */
export function Screenshots({
    value,
    onChange,
    max,
}: {
    value: SupportAttachment[];
    onChange: (next: SupportAttachment[]) => void;
    max: number;
}) {
    const t = useT();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const { colors, spacing } = useTheme();
    const [busy, setBusy] = useState(false);
    // A toast would be drawn under the sheet.
    const [problem, setProblem] = useState('');
    const add = async (from: FileSource | 'clipboard') => {
        setProblem('');
        setBusy(true);
        try {
            let file: LocalFile | null = null;
            if (from === 'clipboard') {
                file = await pasted();
                if (!file) setProblem(t('feedback.panel.noPicture'));
            } else {
                const r = await pickLocalFile(from, {
                    images: true,
                    videos: false,
                });
                if (r.kind === 'denied')
                    setProblem(t('library.permissionCamera'));
                if (r.kind === 'file') file = r.file;
            }
            if (file)
                onChange([...value, await uploadSupportAttachment(ws, file)]);
        } catch (err) {
            setProblem(errorMessage(t, err));
        } finally {
            setBusy(false);
        }
    };
    const full = busy || value.length >= max;
    return (
        <View style={{ gap: spacing.xs }} testID="feedback-screenshots">
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xxs,
                }}
            >
                <View style={{ flex: 1 }}>
                    <SheetText kind="heading">
                        {t('feedback.panel.screenshots')}
                    </SheetText>
                </View>
                {busy ? <ActivityIndicator color={colors.primary} /> : null}
                <IconTap
                    testID="feedback-photos"
                    icon={ImagePlus}
                    label={t('support.attach.screenshot')}
                    disabled={full}
                    onPress={() => void add('photos')}
                />
                <IconTap
                    icon={Camera}
                    label={t('library.fromCamera')}
                    disabled={full}
                    onPress={() => void add('camera')}
                />
                <IconTap
                    testID="feedback-paste"
                    icon={ClipboardPaste}
                    label={t('feedback.panel.paste')}
                    disabled={full}
                    onPress={() => void add('clipboard')}
                />
            </View>
            {value.length ? (
                <View
                    style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        gap: spacing.sm,
                    }}
                >
                    {value.map((a) => (
                        <View key={a.id} style={{ alignItems: 'center' }}>
                            <ImageMedia
                                uri={attachmentUrl(ws, a.id)}
                                ws={ws}
                                headers={headers}
                                label={a.filename}
                                width={96}
                                height={96}
                            />
                            <IconTap
                                icon={X}
                                label={t('feedback.panel.remove', {
                                    name: a.filename,
                                })}
                                onPress={() =>
                                    onChange(value.filter((x) => x.id !== a.id))
                                }
                            />
                        </View>
                    ))}
                </View>
            ) : null}
            {problem ? <SheetText>{problem}</SheetText> : null}
            <SheetText kind="note">
                {t('feedback.panel.customerData')}
            </SheetText>
        </View>
    );
}
