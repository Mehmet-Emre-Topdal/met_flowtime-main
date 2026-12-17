import { baseApi } from '@/store/api/baseApi';

export interface McpAccessDecision {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    state: string | null;
    resource: string | null;
    approved: boolean;
}

export const mcpAccessApi = baseApi.injectEndpoints({
    overrideExisting: true,
    endpoints: (builder) => ({
        decideMcpAccess: builder.mutation<{ redirectUrl: string }, McpAccessDecision>({
            query: (decision) => ({
                url: 'oauth/approve',
                method: 'POST',
                body: decision,
            }),
        }),
    }),
});

export const { useDecideMcpAccessMutation } = mcpAccessApi;
