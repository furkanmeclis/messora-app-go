import { beforeUppercase } from '@/i18n/text';
import * as Clipboard from 'expo-clipboard';
import { Copy, Lock, TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n, useT } from '@/i18n/i18n';
import {
    FormItem,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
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
                    backgroundColor: colors.surfaceSunken,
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

/** A short muted or warning note inside a sheet. */
export function Note({
    children,
    tone = 'muted',
    icon,
    testID,
}: {
    children: ReactNode;
    tone?: 'muted' | 'warning' | 'danger';
    icon?: boolean;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    const color =
        tone === 'warning'
            ? colors.warning
            : tone === 'danger'
              ? colors.danger
              : colors.textMuted;
    return (
        <View
            testID={testID}
            role={tone === 'muted' ? undefined : 'alert'}
            style={{ flexDirection: 'row', gap: spacing.sm }}
        >
            {icon ? <TriangleAlert color={color} size={18} /> : null}
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    {
                        flex: 1,
                        color:
                            tone === 'muted' ? colors.textMuted : colors.text,
                    },
                ]}
            >
                {children}
            </Text>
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
        <NativeSheet visible={secret !== null} onClose={onClose} title={title}>
            <View
                testID="secret-sheet"
                style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
            >
                <Note tone="warning" icon>
                    {body}
                </Note>
                {secret ? (
                    <CopyValue
                        value={secret}
                        label={t('developer.secret.copy')}
                        testID="secret-value"
                    />
                ) : null}
                <SheetButton
                    label={t('developer.secret.done')}
                    onPress={onClose}
                    testID="secret-done"
                />
            </View>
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

/** A label and value line in a sheet. */
export function Field({ label, value }: { label: string; value: string }) {
    const { colors } = useTheme();
    return (
        <View style={{ gap: 2 }}>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {label}
            </Text>
            <Text
                selectable
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.body, { color: colors.text }]}
            >
                {value}
            </Text>
        </View>
    );
}

/** A scrolling body for a full-height sheet. */
export function SheetScroll({
    children,
    testID,
}: {
    children: ReactNode;
    testID?: string;
}) {
    const { spacing } = useTheme();
    return (
        <ScrollView
            testID={testID}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
                paddingHorizontal: spacing.lg,
                paddingBottom: spacing.xxl,
                gap: spacing.md,
            }}
        >
            {children}
        </ScrollView>
    );
}

/** A small caps group heading inside a sheet. */
export function SheetHeading({
    children,
    right,
}: {
    children: string;
    right?: ReactNode;
}) {
    const { colors } = useTheme();
    const { locale } = useI18n();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 32,
            }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.footnote,
                    {
                        flex: 1,
                        color: colors.textMuted,
                        textTransform: 'uppercase',
                    },
                ]}
            >
                {beforeUppercase(children, locale)}
            </Text>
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
