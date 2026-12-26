import type { NextApiRequest, NextApiResponse } from 'next';
import { isAllowedRedirectUri, registerClient } from '@/lib/mcp/mcpOAuth';

interface ClientRegistrationBody {
    client_name?: string;
    redirect_uris?: unknown;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    const body = req.body as ClientRegistrationBody;
    const redirectUris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((uri): uri is string => typeof uri === 'string') : [];
    if (redirectUris.length === 0 || !redirectUris.every(isAllowedRedirectUri)) {
        return res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Sadece Claude, Gemini veya yerel adres yönlendirmelerine izin verilir' });
    }

    try {
        const clientName = typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim().slice(0, 100) : 'MCP istemcisi';
        const clientId = await registerClient(clientName, redirectUris);
        return res.status(201).json({
            client_id: clientId,
            client_id_issued_at: Math.floor(Date.now() / 1000),
            client_name: clientName,
            redirect_uris: redirectUris,
            grant_types: ['authorization_code', 'refresh_token'],
            response_types: ['code'],
            token_endpoint_auth_method: 'none',
        });
    } catch (error) {
        console.error('[/api/oauth/register]', error);
        return res.status(500).json({ error: 'server_error' });
    }
}
