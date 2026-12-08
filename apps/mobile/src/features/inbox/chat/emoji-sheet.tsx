import { useEffect, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { useT } from '@/i18n/i18n';
import { NativeSheet, SheetText } from '@/ui/kit';

import { EMOJI_GROUPS, emojisOf, recentEmojis, rememberEmoji } from './emojis';

/** All the other reactions, behind the bar's "+"; the recent ones first. */
export function EmojiSheet({
    visible,
    onClose,
    onPick,
}: {
    visible: boolean;
    onClose: () => void;
    onPick: (emoji: string) => void;
}) {
    const t = useT();
    const win = useWindowDimensions();
    const [recent, setRecent] = useState<string[]>([]);
    useEffect(() => {
        if (!visible) return;
        let alive = true;
        void recentEmojis().then((list) => {
            if (alive) setRecent(list);
        });
        return () => {
            alive = false;
        };
    }, [visible]);
    const columns = Math.max(
        6,
        Math.floor((Math.min(win.width, 640) - 32) / 48),
    );
    const pick = (emoji: string) => {
        void rememberEmoji(emoji);
        onPick(emoji);
        onClose();
    };
    const grid = (emojis: readonly string[], group: string) => (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {emojis.map((e) => (
                <Pressable
                    key={e}
                    testID={`emoji-${group}-${e}`}
                    role="button"
                    accessibilityLabel={t('inbox.chat.reactWith', { emoji: e })}
                    onPress={() => pick(e)}
                    style={({ pressed }) => ({
                        width: `${100 / columns}%`,
                        height: 48,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.5 : 1,
                    })}
                >
                    <Text
                        allowFontScaling={false}
                        style={{ fontSize: 30, lineHeight: 38 }}
                    >
                        {e}
                    </Text>
                </Pressable>
            ))}
        </View>
    );
    return (
        <NativeSheet
            testID="emoji-sheet"
            visible={visible}
            onClose={onClose}
            size="half"
            title={t('inbox.chat.react')}
        >
            {visible ? (
                <>
                    {recent.length ? (
                        <View>
                            <SheetText kind="heading">
                                {t('inbox.emoji.recent')}
                            </SheetText>
                            {grid(recent, 'recent')}
                        </View>
                    ) : null}
                    {EMOJI_GROUPS.map((g) => (
                        <View key={g.id}>
                            <SheetText kind="heading">
                                {t(`inbox.emoji.${g.id}`)}
                            </SheetText>
                            {grid(emojisOf(g), g.id)}
                        </View>
                    ))}
                </>
            ) : null}
        </NativeSheet>
    );
}
