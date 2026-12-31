import { useEffect } from 'react';

/** How many sheets are open: nothing else offers itself meanwhile. */
let open = 0;

export const anySheetOpen = () => open > 0;

export function useCountSheet(visible: boolean) {
    useEffect(() => {
        if (!visible) return;
        open += 1;
        return () => {
            open -= 1;
        };
    }, [visible]);
}
