import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import type { ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/design/theme';

import { AndroidActionMenu, AndroidContextMenu } from './menu-android';

/** An SF Symbol name (iOS only; Android menus show the title alone). */
export type MenuIcon = Extract<MenuAction['image'], string>;

export type MenuItem = {
    id: string;
    title: string;
    icon?: MenuIcon;
    destructive?: boolean;
    disabled?: boolean;
    /** Shows a check mark (a choice). */
    checked?: boolean;
    hidden?: boolean;
    /** A submenu, or an inline group with `inline`. */
    children?: MenuItem[];
    inline?: boolean;
};

/** Converts the kit's items to the native menu's actions. */
export function menuActions(items: readonly MenuItem[]): MenuAction[] {
    return items.map((i) => ({
        id: i.id,
        title: i.title,
        image: Platform.OS === 'ios' ? i.icon : undefined,
        state: i.checked === undefined ? undefined : i.checked ? 'on' : 'off',
        attributes: {
            destructive: i.destructive,
            disabled: i.disabled,
            hidden: i.hidden,
        },
        subactions: i.children ? menuActions(i.children) : undefined,
        displayInline: i.inline,
    }));
}

export type ContextMenuTrigger = {
    /**
     * Android: pass it to the trigger's own `onLongPress` (a pressable
     * inside the menu takes the touch). Undefined on iOS, where the system
     * context menu handles the long press itself.
     */
    onLongPress?: () => void;
};

/**
 * A long-press context menu: the SwiftUI context menu (with its lifted
 * preview) on iOS, a Material 3 dropdown anchored to the item on Android
 * (`menu-android.tsx`: the item keeps its own width, the menu its brand
 * surface).
 * The trigger is a render function so a pressable inside can open the
 * menu on Android:
 *
 * ```tsx
 * <ContextMenu items={items} onSelect={run}>
 *   {({ onLongPress }) => <Pressable onPress={open} onLongPress={onLongPress}>…</Pressable>}
 * </ContextMenu>
 * ```
 */
export function ContextMenu({
    items,
    onSelect,
    title,
    children,
    style,
    testID,
}: {
    items: readonly MenuItem[];
    onSelect: (id: string) => void;
    /** iOS: a title above the actions. */
    title?: string;
    children: (trigger: ContextMenuTrigger) => ReactNode;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    const { scheme } = useTheme();
    if (Platform.OS === 'android')
        return (
            <AndroidContextMenu
                items={items}
                onSelect={onSelect}
                style={style}
                testID={testID}
            >
                {children}
            </AndroidContextMenu>
        );
    return (
        <MenuView
            title={title}
            actions={menuActions(items)}
            onPressAction={(e) => onSelect(e.nativeEvent.event)}
            shouldOpenOnLongPress
            colorScheme={scheme}
            style={style}
            testID={testID}
        >
            {children({ onLongPress: undefined })}
        </MenuView>
    );
}

/**
 * A menu opened by a tap on its trigger (a header button, a "more" icon):
 * SwiftUI `Menu` on iOS, a Material 3 dropdown on Android. The trigger
 * should not be a pressable itself; give it an accessibility label.
 */
export function ActionMenu({
    items,
    onSelect,
    title,
    label,
    children,
    testID,
}: {
    items: readonly MenuItem[];
    onSelect: (id: string) => void;
    title?: string;
    /** The trigger's name for screen readers. */
    label: string;
    children: ReactNode;
    testID?: string;
}) {
    const { scheme } = useTheme();
    if (Platform.OS === 'android')
        return (
            <AndroidActionMenu
                items={items}
                onSelect={onSelect}
                label={label}
                testID={testID}
            >
                {children}
            </AndroidActionMenu>
        );
    return (
        <MenuView
            title={title}
            actions={menuActions(items)}
            onPressAction={(e) => onSelect(e.nativeEvent.event)}
            colorScheme={scheme}
            testID={testID}
        >
            <View
                accessible
                accessibilityRole="button"
                accessibilityLabel={label}
                style={{
                    minWidth: 36,
                    minHeight: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {children}
            </View>
        </MenuView>
    );
}
