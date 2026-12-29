'use client';

import {
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type RefObject,
} from 'react';

const useIsoLayoutEffect =
    typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Stops what root's pictures, videos and sound still load once it leaves
 * the page. A browser finishes the download of a removed element
 * otherwise, and the conversation opened next waits behind it.
 */
export function useCancelLoads(root: RefObject<HTMLElement | null>) {
    useIsoLayoutEffect(() => {
        const el = root.current;
        if (!el) return;
        let stopped: [HTMLImageElement | HTMLMediaElement, string][] = [];
        // React runs this twice in development: undo the first clean-up.
        const again = el as HTMLElement & { stopped?: typeof stopped };
        for (const [m, src] of again.stopped ?? []) m.setAttribute('src', src);
        return () => {
            stopped = [];
            for (const m of el.querySelectorAll<
                HTMLImageElement | HTMLMediaElement
            >('img[src], video[src], audio[src]')) {
                if (m instanceof HTMLImageElement && m.complete) continue;
                stopped.push([m, m.getAttribute('src')!]);
                m.removeAttribute('src');
                if (m instanceof HTMLMediaElement) m.load();
            }
            again.stopped = stopped;
        };
    }, [root]);
}

/**
 * A picture of a message: its small copy, a link to the original. srcs are
 * its addresses, best first; the next one is tried when one fails (a
 * library file the viewer does not see there is served to them through the
 * conversation).
 */
export function ThreadImage({
    srcs,
    original,
    alt,
}: {
    srcs: string[];
    original: string;
    alt: string;
}) {
    const root = useRef<HTMLAnchorElement>(null);
    const [failed, setFailed] = useState<string[]>([]);
    useCancelLoads(root);
    const src = srcs.find((s) => !failed.includes(s)) ?? srcs.at(-1)!;
    const fail = () =>
        setFailed((f) =>
            f.includes(src) || src === srcs.at(-1) ? f : [...f, src],
        );
    return (
        <a
            ref={root}
            href={original}
            target="_blank"
            rel="noopener"
            className="block w-fit"
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- served by the BFF with the session, not optimisable */}
            <img
                src={src}
                alt={alt}
                className="max-h-72 rounded-md"
                loading="lazy"
                // An error before hydration fires no onError: catch it here.
                ref={(img) => {
                    if (
                        img?.getAttribute('src') &&
                        img.complete &&
                        img.naturalWidth === 0
                    ) {
                        fail();
                    }
                }}
                onError={fail}
            />
        </a>
    );
}

/**
 * Video or sound of a message. Nothing is loaded until it is scrolled into
 * view, then its length and first picture; the rest when it is played (the
 * server answers byte ranges).
 */
export function ThreadPlayer({
    kind,
    src,
    label,
}: {
    kind: 'video' | 'audio';
    src: string;
    label?: string;
}) {
    const root = useRef<HTMLSpanElement>(null);
    const [seen, setSeen] = useState(false);
    useCancelLoads(root);
    useEffect(() => {
        const el = root.current;
        if (!el) return;
        const io = new IntersectionObserver((entries) => {
            if (entries.some((e) => e.isIntersecting)) {
                setSeen(true);
                io.disconnect();
            }
        });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    const preload = seen ? 'metadata' : 'none';
    return (
        <span ref={root} className="block">
            {kind === 'video' ? (
                <video
                    src={src}
                    controls
                    preload={preload}
                    className="max-h-72 rounded-md"
                />
            ) : (
                <audio
                    src={src}
                    controls
                    preload={preload}
                    aria-label={label}
                />
            )}
        </span>
    );
}
