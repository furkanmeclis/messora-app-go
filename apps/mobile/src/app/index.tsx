import { Redirect } from 'expo-router';

import { useWorkspaces } from '@/workspace/workspaces';

export default function Index() {
    const { active } = useWorkspaces();
    if (!active) return <Redirect href="/sign-in" />;
    if (!active.signedIn)
        return (
            <Redirect
                href={{
                    pathname: '/sign-in',
                    params: { origin: active.origin },
                }}
            />
        );
    return <Redirect href="/inbox" />;
}
