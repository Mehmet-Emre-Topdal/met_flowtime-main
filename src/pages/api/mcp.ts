import type { NextApiRequest, NextApiResponse } from 'next';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createFlowtimeMcpServer } from '@/lib/mcp/flowtimeMcpServer';
import { publicOrigin, userIdForAccessToken } from '@/lib/mcp/mcpOAuth';

async function authenticatedUserId(req: NextApiRequest) {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return null;
    return userIdForAccessToken(authHeader.slice('Bearer '.length));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const userId = await authenticatedUserId(req);
    if (!userId) {
        res.setHeader('WWW-Authenticate', `Bearer resource_metadata="${publicOrigin(req)}/.well-known/oauth-protected-resource/api/mcp"`);
        return res.status(401).json({ error: 'unauthorized' });
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const server = createFlowtimeMcpServer(userId);
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        res.on('close', () => {
            void transport.close();
            void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (error) {
        console.error('[/api/mcp]', error);
        if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
    }
}
