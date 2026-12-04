import {
    createContext,
    useCallback,
    useContext,
    useRef,
    type ComponentRef,
    type ReactNode,
    type RefObject,
} from 'react';
import type { ScrollView, View } from 'react-native';

type ViewRef = ComponentRef<typeof View>;

/** Scrolls the nearest kit scroll view (a sheet, `ScrollBody`) to a view. */
type Reveal = (view: RefObject<ViewRef | null>) => void;

const RevealContext = createContext<Reveal | null>(null);

/** Air above a field the form scrolled to. */
const AIR = 16;

/**
 * Wires a scroll view so fields inside it can bring themselves into view
 * (`useReveal`): `scrollRef` on the scroll view, `innerRef` on one view
 * around its children, and a `RevealProvider` with `reveal` inside it.
 */
export function useRevealRoot() {
    const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
    const innerRef = useRef<ViewRef>(null);
    const reveal = useCallback<Reveal>((view) => {
        const root = innerRef.current;
        if (!root || !view.current?.measureLayout) return;
        view.current.measureLayout(
            root,
            (_x, y) =>
                scrollRef.current?.scrollTo({
                    y: Math.max(0, y - AIR),
                    animated: true,
                }),
            () => undefined,
        );
    }, []);
    return { scrollRef, innerRef, reveal };
}

export function RevealProvider({
    reveal,
    children,
}: {
    reveal: Reveal;
    children: ReactNode;
}) {
    return (
        <RevealContext.Provider value={reveal}>
            {children}
        </RevealContext.Provider>
    );
}

export function useReveal(): Reveal | null {
    return useContext(RevealContext);
}
