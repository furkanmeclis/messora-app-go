import * as Clipboard from 'expo-clipboard';
import { Copy, Lock, TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import { Banner, Button, Sheet, Text, useToast } from '@/ui';

/** A date and time in the app language, or "Never". */
export function useWhen() {
    const { intl, t } = useI18n();
    return (iso: string | null | undefined) =>
        iso ? formatWhen(iso, intl) : t('developer.never');
}

/** A monospaced value with a copy button (addresses, secrets). */
export function CopyValue({
    value,
    label,
    copiedText,
    testID,
}: {
    value: string;
    label: string;
    copiedText?: string;
    testID?: string;
}) {
    const t = useT();
    const toast = useToast();
    const { colors, spacing, radius } = useTheme();
    return (
        <View style={{ gap: spacing.sm }}>
            <View
                style={{
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: colors.surfaceSunken,
                    borderWidth: 1,
                    borderColor: colors.border,
                }}
            >
                <Text
                    testID={testID}
                    selectable
                    style={{ fontFamily: 'monospace' }}
                    accessibilityLabel={`${label}: ${value}`}
                >
                    {value}
                </Text>
            </View>
            <Button
                variant="secondary"
                icon={Copy}
                label={label}
                testID={testID ? `${testID}-copy` : undefined}
                onPress={() => {
                    void Clipboard.setStringAsync(value);
                    toast.show(
                        copiedText ?? t('developer.secret.copied'),
                        'success',
                    );
                }}
            />
        </View>
    );
}

/**
 * A secret shown once (a new API key, a webhook signing secret): copy it,
 * then close. It is never stored by the app.
 */
export function SecretSheet({
    secret,
    title,
    body,
    onClose,
}: {
    secret: string | null;
    title: string;
    body: string;
    onClose: () => void;
}) {
    const t = useT();
    const { spacing } = useTheme();
    return (
        <Sheet visible={secret !== null} onClose={onClose} title={title}>
            <View testID="secret-sheet" style={{ gap: spacing.md }}>
                <Banner tone="warning" icon={TriangleAlert} title={body} />
                {secret ? (
                    <CopyValue
                        value={secret}
                        label={t('developer.secret.copy')}
                        testID="secret-value"
                    />
                ) : null}
                <Button
                    label={t('developer.secret.done')}
                    onPress={onClose}
                    testID="secret-done"
                />
            </View>
        </Sheet>
    );
}

/** The plan no longer includes this; existing items stay visible. */
export function ExistingLockedBanner() {
    const t = useT();
    return (
        <Banner
            testID="existing-locked"
            tone="info"
            icon={Lock}
            title={t('gates.locked')}
            body={t('developer.existingLocked')}
        />
    );
}

/** A label and value line in a detail card. */
export function Field({ label, value }: { label: string; value: string }) {
    const { spacing } = useTheme();
    return (
        <View style={{ gap: spacing.xxs }}>
            <Text variant="caption" color="textMuted">
                {label}
            </Text>
            <Text selectable>{value}</Text>
        </View>
    );
}
