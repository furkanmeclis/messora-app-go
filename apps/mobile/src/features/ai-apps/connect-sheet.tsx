import * as Clipboard from 'expo-clipboard';
import { Check, Copy, Share2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, Share, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { MAX_FONT_SCALE, NativeSheet, SheetButton, systemType } from '@/ui/kit';

import { BRANDS } from './brands';

/** The apps with their own steps; `other` fits every MCP client. */
export const SETUPS = [
    'claude',
    'chatgpt',
    'cursor',
    'vscode',
    'claudeCode',
    'other',
] as const;
export type Setup = (typeof SETUPS)[number];

export const setupBrand = (s: Setup): string | null =>
    s === 'other' ? null : s === 'claudeCode' ? 'claude' : s;

export function setupName(t: ReturnType<typeof useT>, s: Setup): string {
    return s === 'other'
        ? t('aiApps.other')
        : s === 'claudeCode'
          ? 'Claude Code'
          : BRANDS[s]!.name;
}

/** What to paste: the address, or the terminal command that adds it. */
export const setupValue = (s: Setup, endpoint: string): string =>
    s === 'claudeCode'
        ? `claude mcp add --transport http messora ${endpoint}`
        : endpoint;

function Step({
    n,
    title,
    body,
    children,
}: {
    n: number;
    title: string;
    body?: string;
    children?: ReactNode;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.primary,
                }}
            >
                <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                        systemType.subhead,
                        { color: colors.onPrimary, fontWeight: '700' },
                    ]}
                >
                    {n}
                </Text>
            </View>
            <View style={{ flex: 1, gap: spacing.xs, paddingTop: 2 }}>
                <Text
                    accessibilityLabel={`${n}. ${title}`}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.bodyStrong, { color: colors.text }]}
                >
                    {title}
                </Text>
                {body ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {body}
                    </Text>
                ) : null}
                {children}
            </View>
        </View>
    );
}

/**
 * How to connect one AI app, in three steps. Most people add the address on
 * a computer, so it can be copied here or sent there.
 */
export function ConnectSheet({
    setup,
    endpoint,
    onClose,
}: {
    setup: Setup | null;
    endpoint: string;
    onClose: () => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const [copied, setCopied] = useState(false);
    // Keeps its words while the sheet slides out.
    const [last, setLast] = useState<Setup>('claude');
    if (setup && setup !== last) {
        setLast(setup);
        setCopied(false);
    }
    const s = setup ?? last;
    const name = setupName(t, s);
    const value = setupValue(s, endpoint);
    const terminal = s === 'claudeCode';
    const address = (
        <View style={{ gap: spacing.sm }}>
            <View
                style={{
                    padding: spacing.md,
                    borderRadius: 12,
                    backgroundColor: colors.sheetCard,
                }}
            >
                <Text
                    testID="ai-apps-address"
                    selectable
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        {
                            color: colors.text,
                            fontFamily:
                                Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                        },
                    ]}
                >
                    {value}
                </Text>
            </View>
            <SheetButton
                testID="ai-apps-copy"
                icon={copied ? Check : Copy}
                label={t(copied ? 'aiApps.copied' : 'aiApps.copy')}
                onPress={() => {
                    void Clipboard.setStringAsync(value);
                    setCopied(true);
                }}
            />
            <SheetButton
                testID="ai-apps-share"
                plain
                icon={Share2}
                label={t('aiApps.send')}
                onPress={() => void Share.share({ message: value })}
            />
        </View>
    );
    return (
        <NativeSheet
            testID="ai-apps-connect"
            visible={setup !== null}
            onClose={() => {
                setCopied(false);
                onClose();
            }}
            title={
                s === 'other'
                    ? t('aiApps.other')
                    : t('aiApps.setupTitle', { app: name })
            }
            size="full"
        >
            <Step
                n={1}
                title={t(terminal ? 'aiApps.step.run' : 'aiApps.step.copy')}
            >
                {address}
            </Step>
            {terminal ? null : (
                <Step
                    n={2}
                    title={
                        s === 'other'
                            ? t('aiApps.step.addOther')
                            : t('aiApps.step.add', { app: name })
                    }
                    body={t(`aiApps.how.${s}`)}
                />
            )}
            <Step
                n={terminal ? 2 : 3}
                title={t('aiApps.step.allow')}
                body={`${t('aiApps.step.allowBody')} ${t('aiApps.step.done')}`}
            />
        </NativeSheet>
    );
}
