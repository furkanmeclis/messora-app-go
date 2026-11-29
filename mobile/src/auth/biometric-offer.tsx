import { Fingerprint, ScanFace } from 'lucide-react-native';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { usePreferences } from '@/preferences/preferences';
import { Button, Sheet, Text } from '@/ui';

import { authenticate, biometricName, useBiometricSupport } from './biometric';

/**
 * Once, after the first sign-in on a device with Face ID or a fingerprint:
 * the offer to lock the app with it (Settings can change it later).
 */
export function BiometricOffer() {
    const t = useT();
    const { colors, spacing } = useTheme();
    const { preferences, setPreference } = usePreferences();
    const support = useBiometricSupport();
    const visible =
        !preferences.biometricOffered && Boolean(support?.available);
    if (!support) return null;
    const method = biometricName(t, support.kind);
    const Icon = support.kind === 'face' ? ScanFace : Fingerprint;
    const done = () => setPreference('biometricOffered', true);
    return (
        <Sheet
            visible={visible}
            onClose={done}
            title={t('auth.biometricOfferTitle', { method })}
        >
            <View style={{ padding: spacing.lg, gap: spacing.lg }}>
                <View style={{ alignItems: 'center' }}>
                    <Icon color={colors.primary} size={44} />
                </View>
                <Text color="textMuted">
                    {t('auth.biometricOfferBody', { method })}
                </Text>
                <Button
                    testID="biometric-enable"
                    label={t('auth.biometricEnable')}
                    size="lg"
                    block
                    onPress={() => {
                        void authenticate(
                            t('auth.unlockPrompt'),
                            t('common.cancel'),
                        )
                            .then((ok) => {
                                if (ok) setPreference('biometricLock', true);
                            })
                            .finally(done);
                    }}
                />
                <Button
                    testID="biometric-later"
                    label={t('auth.biometricLater')}
                    variant="ghost"
                    block
                    onPress={done}
                />
            </View>
        </Sheet>
    );
}
