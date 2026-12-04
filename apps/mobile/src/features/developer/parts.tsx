import * as Clipboard from 'expo-clipboard';
import { Copy, Lock } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import {
    FormItem,
    MAX_FONT_SCALE,
    NativeSheet,
    Notice,
    SheetButton,
    SheetText,
    systemType,
    useToast,
} from '@/ui/kit';

/** A date and time in the app language, or "Never". */
export function useWhen() {
    const { intl, t } = useI18n();
    return (iso: string | null | undefined) =>
        iso ? formatWhen(iso, intl) : t('developer.never');
}

/** Copies a value and says so. */
export function useCopy() {
    const t = useT();
    const toast = useToast();
    return (value: string, copiedText?: string) => {
        void Clipboard.setStringAsync(value);
        toast.show(copiedText ?? t('developer.secret.copied'), 'success');
    };
}

/**
 * A form row with a value to copy (an address): the value under the
 * title, a copy icon, a tap copies it.
 */
export function CopyItem({
    title,
    value,
    copiedText,
    testID,
}: {
    title: string;
    value: string;
    copiedText?: string;
    testID?: string;
}) {
    const { colors } = useTheme();
    const copy = useCopy();
    return (
        <FormItem
            testID={testID}
            title={title}
            subtitle={value}
            leading={<Copy color={colors.primary} size={18} />}
            onPress={() => copy(value, copiedText)}
        />
    );
}

/** A monospaced value with a copy button, for sheets (secrets). */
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
    const copy = useCopy();
    const { colors, spacing } = useTheme();
    return (
        <View style={{ gap: spacing.sm }}>
            <View
                style={{
                    padding: spacing.md,
                    borderRadius: 10,
                    backgroundColor: colors.sheetCard,
                }}
            >
                <Text
                    testID={testID}
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        { color: colors.text, fontFamily: 'monospace' },
                    ]}
                    accessibilityLabel={`${label}: ${value}`}
                >
                    {value}
                </Text>
            </View>
            <SheetButton
                plain
                label={label}
                testID={testID ? `${testID}-copy` : undefined}
                onPress={() => copy(value, copiedText)}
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
    return (
        <NativeSheet
            testID="secret-sheet"
            visible={secret !== null}
            onClose={onClose}
            title={title}
            action={{
                testID: 'secret-done',
                label: t('common.done'),
                onPress: onClose,
            }}
        >
            <Notice tone="warning" title={body} />
            {secret ? (
                <CopyValue
                    value={secret}
                    label={t('developer.secret.copy')}
                    testID="secret-value"
                />
            ) : null}
        </NativeSheet>
    );
}

/** The plan no longer includes this; existing items stay visible. */
export function ExistingLockedItem() {
    const t = useT();
    const { colors } = useTheme();
    return (
        <FormItem
            testID="existing-locked"
            title={t('gates.locked')}
            subtitle={t('developer.existingLocked')}
            leading={<Lock color={colors.textMuted} size={18} />}
        />
    );
}

/** A heading with a button at its end, inside a sheet. */
export function SheetHeading({
    children,
    right,
}: {
    children: string;
    right?: ReactNode;
}) {
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
                <SheetText kind="heading">{children}</SheetText>
            </View>
            {right}
        </View>
    );
}

/** A tinted text button inline (Select all). */
export function LinkButton({
    label,
    onPress,
    testID,
}: {
    label: string;
    onPress: () => void;
    testID?: string;
}) {
    const { colors } = useTheme();
    return (
        <Text
            testID={testID}
            role="button"
            accessibilityLabel={label}
            onPress={onPress}
            suppressHighlighting
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.subhead, { color: colors.primary, padding: 6 }]}
        >
            {label}
        </Text>
    );
}
