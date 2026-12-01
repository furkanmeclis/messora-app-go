/**
 * Bar heights (0.15–1) for an audio message's waveform. WhatsApp's API
 * gives no samples, so the bars are a stable pattern derived from the
 * message: the same message always looks the same, neighbours differ.
 */
export function waveform(seed: string, count: number): number[] {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    const out: number[] = [];
    let prev = 0.5;
    for (let i = 0; i < count; i++) {
        h = (Math.imul(h ^ (h >>> 13), 1274126177) + i) >>> 0;
        const r = (h % 1000) / 1000;
        // Smooth a little so it reads as speech, not noise.
        const v = Math.min(1, Math.max(0.15, prev * 0.45 + r * 0.55));
        out.push(Math.round(v * 100) / 100);
        prev = v;
    }
    return out;
}

/** Clamps a pinch zoom: 1× to 4×. */
export function clampZoom(scale: number): number {
    return Math.min(4, Math.max(1, scale));
}

/**
 * How far an image zoomed to `scale` may be panned on one axis (its
 * overflow beyond the screen, split on both sides).
 */
export function panLimit(size: number, scale: number): number {
    return Math.max(0, (size * scale - size) / 2);
}

/** The size of a photo in a bubble: its aspect kept within a box. */
export function fitMedia(
    aspect: number | undefined,
    maxWidth: number,
): { width: number; height: number } {
    const a = aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
    const width = maxWidth;
    const height = Math.round(
        Math.min(maxWidth * 1.33, Math.max(maxWidth * 0.56, width / a)),
    );
    return { width, height };
}
