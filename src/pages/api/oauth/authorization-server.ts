import type { NextApiRequest, NextApiResponse } from 'next';
import { MCP_SCOPE, publicOrigin } from '@/lib/mcp/mcpOAuth';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
    const origin = publicOrigin(req);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json({
        issuer: origin,
        authorization_endpoint: `${origin}/oauth/authorize`,
        token_endpoint: `${origin}/api/oauth/token`,
        registration_endpoint: `${origin}/api/oauth/register`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
        scopes_supported: [MCP_SCOPE],
    });
}
