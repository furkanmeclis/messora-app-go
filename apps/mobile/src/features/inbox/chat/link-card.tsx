import { Image } from 'expo-image';
import { Link2 } from 'lucide-react-native';
import { Linking, Pressable, Text, View } from 'react-native';

import { useI18n } from '@/i18n/i18n';
import { systemType } from '@/ui/kit';
import type { Workspace } from '@/workspace/workspaces';

import { conversationMediaUrl, type Headers } from '../media';
import { safeHref } from '../wa-format';
import { linkPicture, linkSite, type LinkPreview } from './link-card-logic';
import type { ChatPalette } from './palette';

/**
 * What a link leads to, as WhatsApp shows it: the page's picture, title,
 * description and host. Everything comes from Messora's server; the app
 * never opens the page itself before the tap.
 */
export function LinkCard({
    preview,
    ws,
    conversationId,
    headers,
    palette,
    width,
}: {
    preview: LinkPreview;
    ws: Workspace;
    conversationId: string;
    headers?: Headers;
    palette: ChatPalette;
    width: number;
}) {
    const { t } = useI18n();
    const picture = linkPicture(preview.image, width);
    const site = linkSite(preview);
    const href = safeHref(preview.url);
    const image =
        picture && preview.image ? (
            <View
                style={{
                    width: picture.width,
                    height: picture.height,
                    backgroundColor: palette.quoteBg,
                }}
            >
                {headers ? (
                    <Image
                        testID="link-card-image"
                        source={{
                            uri: conversationMediaUrl(
                                ws,
                                conversationId,
                                preview.image.id,
                            ),
                            headers,
                        }}
                        style={{ width: picture.width, height: picture.height }}
                        contentFit="cover"
                        cachePolicy="disk"
                        transition={120}
                        accessible={false}
                    />
                ) : null}
            </View>
        ) : null;
    return (
        <Pressable
            testID="link-card"
            role="link"
            accessibilityLabel={[preview.title, preview.description, site]
                .filter(Boolean)
                .join(', ')}
            accessibilityHint={t('inbox.chat.openLink')}
            disabled={!href}
            onPress={() => void (href && Linking.openURL(href))}
            style={({ pressed }) => ({
                width,
                borderRadius: 9,
                overflow: 'hidden',
                backgroundColor: palette.quoteBg,
                flexDirection: picture?.kind === 'side' ? 'row' : 'column',
                opacity: pressed ? 0.8 : 1,
            })}
        >
            {image}
            <View
                style={{
                    flex: picture?.kind === 'side' ? 1 : undefined,
                    paddingHorizontal: 9,
                    paddingVertical: 7,
                    gap: 2,
                    justifyContent: 'center',
                }}
            >
                {preview.title ? (
                    <Text
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.6}
                        style={[
                            systemType.subhead,
                            { color: palette.onBubble, fontWeight: '600' },
                        ]}
                    >
                        {preview.title}
                    </Text>
                ) : null}
                {preview.description ? (
                    <Text
                        numberOfLines={picture?.kind === 'side' ? 1 : 2}
                        maxFontSizeMultiplier={1.6}
                        style={[systemType.footnote, { color: palette.meta }]}
                    >
                        {preview.description}
                    </Text>
                ) : null}
                {site ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                        }}
                    >
                        <Link2 color={palette.meta} size={12} />
                        <Text
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.6}
                            style={[
                                systemType.caption,
                                { color: palette.meta, flexShrink: 1 },
                            ]}
                        >
                            {site}
                        </Text>
                    </View>
                ) : null}
            </View>
        </Pressable>
    );
}
