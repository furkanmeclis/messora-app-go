import { Fingerprint, ScanFace } from 'lucide-react-native';

import { useT } from '@/i18n/i18n';
import { usePreferences } from '@/preferences/preferences';
import { NativeSheet, SheetButton } from '@/ui/kit';

import { authenticate, biometricName, useBiometricSupport } from './biometric';

/**
 * Once, after the first sign-in on a device with Face ID or a fingerprint:
 * the offer to lock the app with it, in a native sheet (Settings can
 * change it later).
 */
export function BiometricOffer() {
    const t = useT();
    const { preferences, setPreference } = usePreferences();
    const support = useBiometricSupport();
    const visible =
        !preferences.biometricOffered && Boolean(support?.available);
    if (!support) return null;
    const method = biometricName(t, support.kind);
    const Icon = support.kind === 'face' ? ScanFace : Fingerprint;
    const done = () => setPreference('biometricOffered', true);
    return (
        <NativeSheet
            visible={visible}
            onClose={done}
            title={t('auth.biometricOfferTitle', { method })}
            icon={Icon}
            subtitle={t('auth.biometricOfferBody', { method })}
            footer={
                <>
                    <SheetButton
                        testID="biometric-enable"
                        label={t('auth.biometricEnable')}
                        onPress={() => {
                            void authenticate(
                                t('auth.unlockPrompt'),
                                t('common.cancel'),
                            )
                                .then((ok) => {
                                    if (ok)
                                        setPreference('biometricLock', true);
                                })
                                .finally(done);
                        }}
                    />
                    <SheetButton
                        testID="biometric-later"
                        label={t('auth.biometricLater')}
                        plain
                        onPress={done}
                    />
                </>
            }
        />
    );
}
