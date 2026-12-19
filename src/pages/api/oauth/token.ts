import type { NextApiRequest, NextApiResponse } from 'next';
import { OAuthRequestError, exchangeAuthorizationCode, exchangeRefreshToken, type ClientCredentials } from '@/lib/mcp/mcpOAuth';

type TokenRequestBody = Record<string, string | undefined>;

function clientCredentialsFromRequest(body: TokenRequestBody, authorizationHeader: string | undefined): ClientCredentials {
    if (authorizationHeader?.startsWith('Basic ')) {
        const decoded = Buffer.from(authorizationHeader.slice('Basic '.length), 'base64').toString('utf8');
        const separatorIndex = decoded.indexOf(':');
        if (separatorIndex === -1) throw new OAuthRequestError('invalid_client', 'Basic kimlik bilgisi hatalı');
        return {
            clientId: decodeURIComponent(decoded.slice(0, separatorIndex)),
            clientSecret: decodeURIComponent(decoded.slice(separatorIndex + 1)),
        };
    }
    return { clientId: body.client_id ?? '', clientSecret: body.client_secret ?? null };
}

async function tokensForRequest(body: TokenRequestBody, authorizationHeader: string | undefined) {
    const credentials = clientCredentialsFromRequest(body, authorizationHeader);
    if (body.grant_type === 'authorization_code') {
        if (!body.code || !body.redirect_uri) {
            throw new OAuthRequestError('invalid_request', 'code ve redirect_uri gerekli');
        }
        return exchangeAuthorizationCode(body.code, credentials, body.redirect_uri, body.code_verifier ?? null);
    }
    if (body.grant_type === 'refresh_token') {
        if (!body.refresh_token) throw new OAuthRequestError('invalid_request', 'refresh_token gerekli');
        return exchangeRefreshToken(body.refresh_token, credentials);
    }
    throw new OAuthRequestError('unsupported_grant_type', 'Desteklenmeyen grant_type');
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    res.setHeader('Cache-Control', 'no-store');

    try {
        return res.status(200).json(await tokensForRequest(req.body as TokenRequestBody, req.headers.authorization));
    } catch (error) {
        if (error instanceof OAuthRequestError) {
            return res.status(error.errorCode === 'invalid_client' ? 401 : 400).json({ error: error.errorCode, error_description: error.message });
        }
        console.error('[/api/oauth/token]', error);
        return res.status(500).json({ error: 'server_error' });
    }
}
