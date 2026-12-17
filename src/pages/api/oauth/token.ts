import type { NextApiRequest, NextApiResponse } from 'next';
import { OAuthRequestError, exchangeAuthorizationCode, exchangeRefreshToken } from '@/lib/mcp/mcpOAuth';

type TokenRequestBody = Record<string, string | undefined>;

async function tokensForRequest(body: TokenRequestBody) {
    const clientId = body.client_id ?? '';
    if (body.grant_type === 'authorization_code') {
        if (!body.code || !body.redirect_uri || !body.code_verifier) {
            throw new OAuthRequestError('invalid_request', 'code, redirect_uri ve code_verifier gerekli');
        }
        return exchangeAuthorizationCode(body.code, clientId, body.redirect_uri, body.code_verifier);
    }
    if (body.grant_type === 'refresh_token') {
        if (!body.refresh_token) throw new OAuthRequestError('invalid_request', 'refresh_token gerekli');
        return exchangeRefreshToken(body.refresh_token, clientId);
    }
    throw new OAuthRequestError('unsupported_grant_type', 'Desteklenmeyen grant_type');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    res.setHeader('Cache-Control', 'no-store');

    try {
        return res.status(200).json(await tokensForRequest(req.body as TokenRequestBody));
    } catch (error) {
        if (error instanceof OAuthRequestError) {
            return res.status(400).json({ error: error.errorCode, error_description: error.message });
        }
        console.error('[/api/oauth/token]', error);
        return res.status(500).json({ error: 'server_error' });
    }
}
