import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { Wallpaper } from '@/features/inbox/chat/wallpaper';
import { chatPalette } from '@/features/inbox/chat/palette';
import type { Headers } from '@/features/inbox/media';
import { TemplateMessage } from '@/features/inbox/template-view';
import type { TemplateView } from '@/features/inbox/template-snapshot';
import type { Workspace } from '@/workspace/workspaces';

/**
 * A template as the customer will see it: our bubble (Messora's indigo,
 * with its tail corner) on the chat's wallpaper, drawn by the chat's own
 * template renderer. Shared by the builder's live preview, a template's
 * detail and the campaign wizard (the same look as the inbox's sender).
 */
export function TemplatePreviewBubble({
    view,
    ws,
    headers,
    label,
    testID,
}: {
    view: TemplateView;
    ws: Workspace;
    headers?: Headers;
    /** Read by screen readers before the message. */
    label: string;
    testID?: string;
}) {
    const { colors, scheme } = useTheme();
    const palette = chatPalette(scheme, colors);
    return (
        <View
            testID={testID}
            accessibilityLabel={label}
            style={{
                borderRadius: 14,
                overflow: 'hidden',
                padding: 14,
                paddingLeft: 40,
            }}
        >
            <Wallpaper color={palette.wallpaper} ink={palette.pattern} />
            <View
                style={{
                    alignSelf: 'flex-end',
                    maxWidth: 320,
                    width: '100%',
                    backgroundColor: palette.outBubble,
                    borderRadius: 12,
                    borderTopRightRadius: 0,
                    padding: 8,
                }}
            >
                <TemplateMessage v={view} ws={ws} headers={headers} compact />
            </View>
        </View>
    );
}
