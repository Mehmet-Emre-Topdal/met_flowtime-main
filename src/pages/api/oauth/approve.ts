import type { NextApiRequest, NextApiResponse } from 'next';
import { verifyToken } from '@/lib/api-auth';
import {
    OAuthRequestError,
    buildRedirectUrl,
    createAuthorizationCode,
    validateAuthorizationRequest,
    type AuthorizationRequest,
} from '@/lib/mcp/mcpOAuth';

interface ApproveBody extends AuthorizationRequest {
    approved: boolean;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const userId = await verifyToken(req, res);
    if (!userId) return;

    const body = req.body as ApproveBody;
    const authorizationRequest: AuthorizationRequest = {
        clientId: String(body.clientId ?? ''),
        redirectUri: String(body.redirectUri ?? ''),
        codeChallenge: String(body.codeChallenge ?? ''),
        codeChallengeMethod: String(body.codeChallengeMethod ?? ''),
        state: typeof body.state === 'string' ? body.state : null,
        resource: typeof body.resource === 'string' ? body.resource : null,
    };

    try {
        await validateAuthorizationRequest(authorizationRequest);
        if (body.approved !== true) {
            const redirectUrl = buildRedirectUrl(authorizationRequest.redirectUri, { error: 'access_denied', state: authorizationRequest.state });
            return res.status(200).json({ redirectUrl });
        }
        const code = await createAuthorizationCode(userId, authorizationRequest);
        const redirectUrl = buildRedirectUrl(authorizationRequest.redirectUri, { code, state: authorizationRequest.state });
        return res.status(200).json({ redirectUrl });
    } catch (error) {
        if (error instanceof OAuthRequestError) return res.status(400).json({ error: error.message });
        console.error('[/api/oauth/approve]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
