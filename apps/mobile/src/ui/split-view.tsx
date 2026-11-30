import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';

/**
 * List/detail layout. On wide windows (tablets, landscape) the list and the
 * selected item sit side by side; on phones only the list shows and the
 * detail is pushed as its own screen by the caller.
 */
export function SplitView({
    list,
    detail,
    testID,
}: {
    list: ReactNode;
    /** Rendered beside the list on wide screens only. */
    detail: ReactNode;
    testID?: string;
}) {
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    if (!split) return <View style={{ flex: 1 }}>{list}</View>;
    return (
        <View testID={testID} style={{ flex: 1, flexDirection: 'row' }}>
            <View
                testID="split-list"
                style={{
                    width: listWidth,
                    borderRightWidth: 1,
                    borderRightColor: colors.border,
                }}
            >
                {list}
            </View>
            <View
                testID="split-detail"
                style={{ flex: 1, backgroundColor: colors.surfaceSunken }}
            >
                {detail}
            </View>
        </View>
    );
}
