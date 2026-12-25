'use client';

import { useEffect, useRef } from 'react';

/** A small picture of a chosen photo, so that the wrong one is not sent. */
export function FileThumb({ file }: { file: File }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const photo = file.type.startsWith('image/');
    useEffect(() => {
        const el = canvas.current;
        if (!photo || !el) return;
        let stale = false;
        createImageBitmap(file, { resizeHeight: 96 })
            .then((picture) => {
                if (stale) return;
                el.width = picture.width;
                el.height = picture.height;
                el.getContext('2d')?.drawImage(picture, 0, 0);
                picture.close();
            })
            // A format the browser cannot show: the name is there.
            .catch(() => {});
        return () => {
            stale = true;
        };
    }, [file, photo]);
    if (!photo) return null;
    return (
        <canvas
            ref={canvas}
            aria-hidden
            className="size-12 shrink-0 rounded-md border object-cover"
        />
    );
}
