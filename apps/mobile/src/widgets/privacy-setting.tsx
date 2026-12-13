import { useEffect, useState } from 'react';

import { useT } from '@/i18n/i18n';
import { usePreferences } from '@/preferences/preferences';
import { FormSection, FormSwitch } from '@/ui/kit';

import { readShowContent, setShowContent } from './sync';

/**
 * Settings › Notifications: "Show names and messages in widgets" (WIDGETS.md
 * §8). Stored on this device. Until the person decides, it follows "Show
 * message previews" (`previews`); app lock turns it off.
 */
export function WidgetPrivacySection({ previews }: { previews: boolean }) {
    const t = useT();
    const { preferences } = usePreferences();
    const [stored, setStored] = useState<boolean | undefined | null>(null);

    useEffect(() => {
        let alive = true;
        void readShowContent().then((v) => {
            if (!alive) return;
            setStored(v);
            // First run: take the push previews setting as the default.
            if (v === undefined) void setShowContent(previews);
        });
        return () => {
            alive = false;
        };
    }, [previews]);

    if (stored === null) return null;
    const locked = preferences.biometricLock;
    const value = !locked && (stored ?? previews);
    return (
        <FormSection footer={t('widgets.settingHint')}>
            <FormSwitch
                testID="prefs-widget-content"
                label={t('widgets.setting')}
                value={value}
                disabled={locked}
                onValueChange={(v) => {
                    setStored(v);
                    void setShowContent(v);
                }}
            />
        </FormSection>
    );
}
