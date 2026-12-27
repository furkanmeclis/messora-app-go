const KEY = 'messora.toastAfterLoad';

export type KeptToast = { title: string; description?: string };

/**
 * Keeps a success message for the page that a full load opens next: a toast
 * shown right before it would be gone before anyone can read it.
 */
export function toastAfterLoad(message: KeptToast) {
    try {
        sessionStorage.setItem(KEY, JSON.stringify(message));
    } catch {
        // No storage: the toast before the load has to do.
    }
}

/** The kept message, once. */
export function takeKeptToast(): KeptToast | null {
    try {
        const raw = sessionStorage.getItem(KEY);
        if (!raw) return null;
        sessionStorage.removeItem(KEY);
        const m = JSON.parse(raw) as Partial<KeptToast> | null;
        return typeof m?.title === 'string'
            ? {
                  title: m.title,
                  ...(typeof m.description === 'string'
                      ? { description: m.description }
                      : {}),
              }
            : null;
    } catch {
        return null;
    }
}
