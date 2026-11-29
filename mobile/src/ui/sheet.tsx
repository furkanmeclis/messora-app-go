import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReducedMotion } from '@/design/motion';
import { useTheme } from '@/design/theme';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';

import { Text } from './text';

/**
 * A bottom sheet on phones and a centred dialog on wide screens. Slides in,
 * or fades with reduced motion. The scrim and the system back gesture close it.
 */
export function Sheet({
    visible,
    onClose,
    title,
    children,
}: {
    visible: boolean;
    onClose: () => void;
    title?: string;
    children: ReactNode;
}) {
    const { colors, radius, spacing, elevation } = useTheme();
    const insets = useSafeAreaInsets();
    const reduced = useReducedMotion();
    const { size } = useLayout();
    const t = useT();
    const dialog = size !== 'compact';
    return (
        <Modal
            visible={visible}
            transparent
            statusBarTranslucent
            navigationBarTranslucent
            animationType={reduced || dialog ? 'fade' : 'slide'}
            onRequestClose={onClose}
        >
            <View
                style={[
                    styles.root,
                    { justifyContent: dialog ? 'center' : 'flex-end' },
                ]}
            >
                <Pressable
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: colors.scrim },
                    ]}
                    onPress={onClose}
                    accessibilityLabel={t('common.close')}
                    role="button"
                />
                <View
                    accessibilityViewIsModal
                    style={[
                        elevation.high,
                        {
                            backgroundColor: colors.surfaceRaised,
                            borderRadius: radius.xxl,
                            borderBottomLeftRadius: dialog ? radius.xxl : 0,
                            borderBottomRightRadius: dialog ? radius.xxl : 0,
                            paddingBottom: dialog
                                ? spacing.xl
                                : insets.bottom + spacing.lg,
                            paddingTop: spacing.sm,
                            maxHeight: '85%',
                            width: dialog ? 480 : '100%',
                            alignSelf: 'center',
                        },
                    ]}
                >
                    {!dialog ? (
                        <View
                            style={[
                                styles.grabber,
                                { backgroundColor: colors.borderStrong },
                            ]}
                        />
                    ) : null}
                    {title ? (
                        <Text
                            variant="heading"
                            style={{
                                paddingHorizontal: spacing.xl,
                                paddingVertical: spacing.md,
                            }}
                        >
                            {title}
                        </Text>
                    ) : null}
                    <ScrollView
                        contentContainerStyle={{
                            paddingHorizontal: spacing.sm,
                        }}
                        bounces={false}
                    >
                        {children}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    grabber: {
        width: 36,
        height: 4,
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: 4,
    },
});
