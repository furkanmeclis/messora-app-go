import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The emojis behind the reaction bar's "+". WhatsApp takes any emoji as a
 * reaction; this is the part people use, by the usual groups.
 */
export const EMOJI_GROUPS = [
    {
        id: 'smileys',
        emojis: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 😈 💀 💩 🤡 👻 👽 🤖',
    },
    {
        id: 'people',
        emojis: '👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✊ 👊 🤛 🤜 💪 ✍️ 💅 👀 👁️ 👄 🧠 🙋 🙆 🙅 🤷 🤦 🙇 💁 🏃 💃 🕺 👶 👪',
    },
    {
        id: 'hearts',
        emojis: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 🔥 ⭐ 🌟 ✨ ⚡ ✅ ❌ ❓ ❗ ➕ ➖ 💬 🔔 🎵',
    },
    {
        id: 'nature',
        emojis: '🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🐴 🦄 🐝 🦋 🐢 🐙 🐬 🐳 💐 🌸 🌹 🌻 🌷 🌱 🌳 🍀 🍁 ☀️ 🌤️ ☁️ 🌧️ ⛄ 🌈 🌙',
    },
    {
        id: 'food',
        emojis: '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥝 🍅 🥑 🌽 🥕 🍞 🥐 🧀 🍳 🥞 🍔 🍟 🍕 🌮 🥗 🍝 🍣 🍰 🎂 🧁 🍫 🍿 🍩 🍪 ☕ 🍵 🥤 🍺 🍷 🥂 🍾',
    },
    {
        id: 'things',
        emojis: '🎉 🎊 🎈 🎁 🏆 🥇 ⚽ 🏀 🎯 🎮 🎬 📷 📞 📱 💻 ⌚ 💡 📦 📬 ✉️ 📄 📌 📎 🔍 🔒 🔑 🛠️ 🧾 💳 💰 💸 🛒 🛍️ 👕 👗 👟 👜 💍 🚗 🚕 🚚 🚲 ✈️ 🚀 ⛵ 🏠 🏢 🏥 🏖️ 🗓️ ⏰ ⏳',
    },
] as const;

export type EmojiGroup = (typeof EMOJI_GROUPS)[number]['id'];

export const emojisOf = (g: (typeof EMOJI_GROUPS)[number]): string[] =>
    g.emojis.split(' ');

const KEY = 'messora.reactions.recent';
export const MAX_RECENT = 16;

/** The picked emoji first, once, with a limit. */
export function addRecentEmoji(list: readonly string[], emoji: string) {
    return [emoji, ...list.filter((e) => e !== emoji)].slice(0, MAX_RECENT);
}

export async function recentEmojis(): Promise<string[]> {
    try {
        const v = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]');
        return Array.isArray(v)
            ? v
                  .filter((e): e is string => typeof e === 'string')
                  .slice(0, MAX_RECENT)
            : [];
    } catch {
        return [];
    }
}

export async function rememberEmoji(emoji: string): Promise<void> {
    const next = addRecentEmoji(await recentEmojis(), emoji);
    await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(
        () => undefined,
    );
}
