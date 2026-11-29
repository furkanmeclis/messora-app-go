import { useWindowDimensions } from 'react-native';

/**
 * Window size classes (Material 3 widths, used for both platforms):
 * compact < 600 dp (phones), medium 600–1023 (small tablets, phones in
 * landscape, iPad split screen), expanded ≥ 1024 (tablets).
 */
export type SizeClass = 'compact' | 'medium' | 'expanded';

export const breakpoints = { medium: 600, expanded: 1024 } as const;

export type Layout = {
    width: number;
    height: number;
    size: SizeClass;
    landscape: boolean;
    /** Bottom tab bar, an icon rail, or a full sidebar. */
    navigation: 'tabs' | 'rail' | 'sidebar';
    /** Lists show their detail side by side instead of pushing it. */
    split: boolean;
    /** Width of the list column in a split layout. */
    listWidth: number;
};

export function layoutFor(width: number, height: number): Layout {
    const size: SizeClass =
        width >= breakpoints.expanded
            ? 'expanded'
            : width >= breakpoints.medium
              ? 'medium'
              : 'compact';
    // A phone on its side is wide but short: keep the tab bar, which takes
    // less room than a rail, and split only when there is real width.
    const shortLandscape = height < 480;
    const navigation =
        size === 'expanded'
            ? 'sidebar'
            : size === 'medium' && !shortLandscape
              ? 'rail'
              : 'tabs';
    const split = width >= 720;
    return {
        width,
        height,
        size,
        landscape: width > height,
        navigation,
        split,
        listWidth: split
            ? Math.round(Math.min(420, Math.max(300, width * 0.36)))
            : width,
    };
}

export function useLayout(): Layout {
    const { width, height } = useWindowDimensions();
    return layoutFor(width, height);
}
