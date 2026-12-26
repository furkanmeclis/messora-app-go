'use client';

import { useId, useTransition } from 'react';
import { ImageDown } from 'lucide-react';
import { toast } from 'sonner';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useStoredFlag } from '@/hooks/use-stored-flag';
import { useT } from '@/i18n/client';
import { syncAccountAction } from '../settings/phone-numbers/actions';
import { importTemplateMediaAction, templateAccountsAction } from './actions';

/** One request works for about 20 seconds; many templates take several. */
const MAX_ROUNDS = 15;

/** Saves the images of the accounts' synced templates and says what happened. */
export function useTemplateMediaImport() {
    const t = useT();
    return async (accounts: string[]): Promise<void> => {
        let saved = 0;
        let existing = 0;
        let failed = 0;
        for (const id of accounts) {
            let left = Infinity;
            let broken = 0;
            for (let round = 0; round < MAX_ROUNDS; round++) {
                const r = await importTemplateMediaAction(id);
                if (!notify(r)) return;
                saved += r.data.saved;
                // The next round looks at the same files and failures again.
                if (round === 0) existing += r.data.existing;
                broken = r.data.failed;
                if (r.data.storage_full) {
                    toast.error(t('library.fromTemplates.storageFull'));
                    return;
                }
                if (r.data.remaining === 0 || r.data.remaining >= left) break;
                left = r.data.remaining;
            }
            failed += broken;
        }
        if (saved > 0) {
            toast.success(t('library.fromTemplates.saved', { count: saved }));
        } else if (existing > 0) {
            toast.info(t('library.fromTemplates.nothingNew'));
        } else if (failed === 0) {
            toast.info(t('library.fromTemplates.none'));
        }
        if (failed > 0) {
            toast.error(t('library.fromTemplates.failed', { count: failed }));
        }
    };
}

/** Whether a template sync also saves the images; kept in this browser. */
export function useSaveTemplateMedia(): [boolean, (v: boolean) => void] {
    return useStoredFlag('messora.sync-template-media', false);
}

/** The choice beside a "sync templates" button. */
export function SaveTemplateMediaChoice({ disabled }: { disabled?: boolean }) {
    const t = useT();
    const id = useId();
    const [on, set] = useSaveTemplateMedia();
    return (
        <div className="flex items-center gap-2">
            <Checkbox
                id={id}
                checked={on}
                disabled={disabled}
                data-testid="sync-save-media"
                onCheckedChange={(v) => set(v === true)}
            />
            <Label
                htmlFor={id}
                className="text-xs font-normal text-muted-foreground"
            >
                {t('library.fromTemplates.choice')}
            </Label>
        </div>
    );
}

/** The library's own button: syncs every account, then saves the images. */
export function ImportTemplateMediaButton({ onDone }: { onDone: () => void }) {
    const t = useT();
    const { guard } = useReauth();
    const save = useTemplateMediaImport();
    const [pending, start] = useTransition();
    const run = () =>
        start(async () => {
            const accounts = await templateAccountsAction();
            if (!notify(accounts)) return;
            if (accounts.data.length === 0) {
                toast.info(t('library.fromTemplates.noAccounts'));
                return;
            }
            // Meta's image addresses expire: read the templates again first.
            const synced: string[] = [];
            for (const a of accounts.data) {
                const r = await guard(() => syncAccountAction(a.id));
                if (r.ok) synced.push(a.id);
                else toast.error(`${a.name}: ${r.message}`);
            }
            if (synced.length === 0) return;
            await save(synced);
            onDone();
        });
    return (
        <Button
            variant="outline"
            size="sm"
            disabled={pending}
            data-testid="library-from-templates"
            title={t('library.fromTemplates.hint')}
            onClick={run}
        >
            {pending ? <Spinner /> : <ImageDown />}{' '}
            {pending
                ? t('library.fromTemplates.working')
                : t('library.fromTemplates.action')}
        </Button>
    );
}
