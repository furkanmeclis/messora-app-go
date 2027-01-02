import { useState } from 'react';

import { apiBaseUrl } from '@/api/host';
import { useApi } from '@/api/use-api';
import { downloadAndShare, useAuthHeaders } from '@/features/inbox/media';
import { useT } from '@/i18n/i18n';
import { useToast } from '@/ui/kit';

import type { AssistantFile } from './logic';

/** Downloads a file of the assistant to the share sheet. */
export function useOpenFile(file: AssistantFile) {
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const t = useT();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const uri = `${apiBaseUrl(ws.origin)}/assistant/files/${file.id}/content`;
    const open = async () => {
        setBusy(true);
        try {
            await downloadAndShare({
                uri,
                ws,
                headers,
                filename: file.name.replace(/[^\p{L}\p{N}_.\- ]+/gu, '_'),
                mimeType: file.mime_type,
            });
        } catch {
            toast.show(t('inbox.media.unavailable'), 'error');
        } finally {
            setBusy(false);
        }
    };
    return { ws, headers, uri, busy, open };
}
