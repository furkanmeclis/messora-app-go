'use client';

import { useEffect, useRef } from 'react';

/** A small picture of a chosen photo, so that the wrong one is not sent. */
export function FileThumb({ file }: { file: File }) {
    const img = useRef<HTMLImageElement>(null);
    const photo = file.type.startsWith('image/');
    useEffect(() => {
        if (!photo || !img.current) return;
        const url = URL.createObjectURL(file);
        img.current.src = url;
        return () => URL.revokeObjectURL(url);
    }, [file, photo]);
    if (!photo) return null;
    return (
        // eslint-disable-next-line @next/next/no-img-element -- a local file
        <img
            ref={img}
            alt=""
            className="size-12 shrink-0 rounded-md border object-cover"
        />
    );
}
