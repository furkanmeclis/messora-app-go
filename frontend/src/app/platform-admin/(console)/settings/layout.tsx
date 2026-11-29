import { SettingsNav } from './settings-nav';

/** Platform settings ("Platform ayarları") with their own sub-navigation. */
export default function SettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:gap-10">
            <SettingsNav />
            <div className="min-w-0">{children}</div>
        </div>
    );
}
