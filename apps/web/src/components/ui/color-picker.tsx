'use client';

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Slider as SliderPrimitive } from 'radix-ui';
import { hsvToHex, type Hsv } from '@/lib/color';

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Any colour: an area of saturation and brightness, and a bar of hues. */
export function ColorPicker({
    value: hsv,
    onChange,
    labels,
}: {
    /** Not hex: black and grey have no hue of their own. */
    value: Hsv;
    onChange: (value: Hsv) => void;
    labels: {
        area: string;
        hue: string;
        value: (saturation: number, brightness: number) => string;
    };
}) {
    const area = useRef<HTMLDivElement>(null);
    const point = (e: PointerEvent) => {
        const r = area.current!.getBoundingClientRect();
        onChange({
            ...hsv,
            s: clamp((e.clientX - r.left) / r.width),
            v: clamp(1 - (e.clientY - r.top) / r.height),
        });
    };
    const move = (e: KeyboardEvent) => {
        const step = e.shiftKey ? 0.1 : 0.02;
        const by = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, step],
            ArrowDown: [0, -step],
        }[e.key];
        if (!by) return;
        e.preventDefault();
        onChange({
            ...hsv,
            s: clamp(hsv.s + by[0]!),
            v: clamp(hsv.v + by[1]!),
        });
    };
    const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });
    return (
        <>
            <div
                ref={area}
                role="slider"
                tabIndex={0}
                aria-label={labels.area}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(hsv.s * 100)}
                aria-valuetext={labels.value(
                    Math.round(hsv.s * 100),
                    Math.round(hsv.v * 100),
                )}
                onKeyDown={move}
                onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    point(e);
                }}
                onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                        point(e);
                }}
                className="relative h-28 cursor-crosshair touch-none rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
                style={{
                    background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})`,
                }}
            >
                <span
                    aria-hidden
                    className="absolute size-4 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-black/30"
                    style={{
                        left: `${hsv.s * 100}%`,
                        bottom: `${hsv.v * 100}%`,
                        backgroundColor: hsvToHex(hsv),
                    }}
                />
            </div>
            <SliderPrimitive.Root
                min={0}
                max={359}
                value={[Math.round(hsv.h)]}
                onValueChange={([h]) => onChange({ ...hsv, h: h ?? 0 })}
                className="relative flex w-full touch-none items-center py-1 select-none"
            >
                <SliderPrimitive.Track
                    className="h-3 grow rounded-full"
                    style={{
                        background:
                            'linear-gradient(to right, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00)',
                    }}
                />
                <SliderPrimitive.Thumb
                    aria-label={labels.hue}
                    className="block size-4 rounded-full border-2 border-white shadow ring-1 ring-black/30 outline-none focus-visible:ring-4 focus-visible:ring-ring/60"
                    style={{ backgroundColor: pure }}
                />
            </SliderPrimitive.Root>
        </>
    );
}
