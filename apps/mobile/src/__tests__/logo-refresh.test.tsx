import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { useLogoRefresh } from '@/workspace/brand';
import { WorkspaceProvider, useWorkspaces } from '@/workspace/workspaces';

const mockGet = jest.fn();
jest.mock('@/api/use-api', () => ({ clientFor: () => ({ GET: mockGet }) }));

const URL = 'https://app.x.tech';
const membership = (current: boolean, logo: string | null) => ({
    current,
    role: { key: 'owner', name: 'Owner' },
    tenant: { id: 't', slug: 's', name: 'N', logo_url: logo },
    url: URL,
});

function Probe() {
    useLogoRefresh();
    return <Text testID="logo">{String(useWorkspaces().active?.logoUrl)}</Text>;
}

async function show(stored: string | null, memberships: unknown[]) {
    mockGet.mockResolvedValue({
        data: { data: memberships },
        response: { ok: true, status: 200 },
    });
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    await render(
        <QueryClientProvider client={client}>
            <WorkspaceProvider
                initial={{
                    activeId: 'a',
                    workspaces: [
                        {
                            id: 'a',
                            host: 'app.x.tech',
                            origin: URL,
                            name: 'N',
                            logoUrl: stored,
                            signedIn: true,
                            addedAt: '2026-12-01T00:00:00Z',
                        },
                    ],
                }}
            >
                <Probe />
            </WorkspaceProvider>
        </QueryClientProvider>,
    );
}
const logo = () => screen.getByTestId('logo').props.children;

it('shows a logo uploaded after sign-in, with its full address', async () => {
    await show(null, [
        membership(false, 'https://other.x.tech/bff/logo?v=9'),
        membership(true, '/bff/logo?v=2'),
    ]);
    await waitFor(() => expect(logo()).toBe(`${URL}/bff/logo?v=2`));
});

it('drops a logo that was removed', async () => {
    await show(`${URL}/bff/logo?v=1`, [membership(true, null)]);
    await waitFor(() => expect(logo()).toBe('null'));
});

it('keeps the logo when the workspace is not in the list', async () => {
    await show(`${URL}/bff/logo?v=1`, []);
    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    expect(logo()).toBe(`${URL}/bff/logo?v=1`);
});
