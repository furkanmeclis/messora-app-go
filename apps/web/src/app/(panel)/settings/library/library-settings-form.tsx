'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/notify';
import { useT } from '@/i18n/client';
import { saveLibrarySettingsAction } from '../../library/actions';

export function LibrarySettingsForm({
    shareByDefault,
    readOnly,
}: {
    shareByDefault: boolean;
    readOnly: boolean;
}) {
    const t = useT();
    const [share, setShare] = useState(shareByDefault);
    return (
        <div className="space-y-4 rounded-xl border p-4">
            <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                    <Label htmlFor="settings-library-share">
                        {t('library.settings.shareByDefault')}
                    </Label>
                    <p className="text-xs text-muted-foreground">
                        {t('library.settings.shareByDefaultHint')}
                    </p>
                </div>
                <Switch
                    id="settings-library-share"
                    checked={share}
                    disabled={readOnly}
                    data-testid="settings-library-share"
                    onCheckedChange={async (v) => {
                        setShare(v);
                        if (!notify(await saveLibrarySettingsAction(v))) {
                            setShare(!v);
                        }
                    }}
                />
            </div>
            <p className="border-t pt-3 text-sm">
                <Link
                    href="/library"
                    className="text-primary underline-offset-4 hover:underline"
                >
                    {t('library.title')}
                </Link>
            </p>
        </div>
    );
}
