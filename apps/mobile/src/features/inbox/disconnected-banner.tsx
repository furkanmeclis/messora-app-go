import { Unplug } from 'lucide-react-native';
import { View } from 'react-native';

import type { Schemas } from '@/api/client';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { systemType } from '@/ui/kit';
import { Text } from '@/ui/text';

type Conversation = Schemas['Conversation'];

/**
 * WhatsApp is disconnected for numbers of these conversations: replies wait
 * until someone connects it again (in the web panel).
 */
export function DisconnectedBanner({
    conversations,
}: {
    conversations: readonly Conversation[];
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const numbers = [
        ...new Set(
            conversations
                .filter((c) => c.phone_number.disconnected)
                .map((c) => c.phone_number.display_phone_number),
        ),
    ];
    if (numbers.length === 0) return null;
    return (
        <View
            testID="inbox-disconnected"
            accessibilityRole="alert"
            style={{
                flexDirection: 'row',
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 8,
                backgroundColor: colors.surface,
                borderBottomWidth: 0.5,
                borderBottomColor: colors.border,
            }}
        >
            <Unplug color={colors.danger} size={16} />
            <View style={{ flex: 1, gap: 2 }}>
                <Text
                    style={[
                        systemType.footnote,
                        { color: colors.danger, fontWeight: '600' },
                    ]}
                >
                    {t('inbox.disconnected.title')}
                </Text>
                <Text style={[systemType.footnote, { color: colors.text }]}>
                    {t('inbox.disconnected.body', {
                        number: numbers.join(', '),
                    })}
                </Text>
            </View>
        </View>
    );
}
