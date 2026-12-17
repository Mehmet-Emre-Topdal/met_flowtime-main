import type { NextApiRequest, NextApiResponse } from 'next';
import { MCP_SCOPE, mcpResourceUrl, publicOrigin } from '@/lib/mcp/mcpOAuth';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
    const origin = publicOrigin(req);
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.status(200).json({
        resource: mcpResourceUrl(origin),
        authorization_servers: [origin],
        scopes_supported: [MCP_SCOPE],
        bearer_methods_supported: ['header'],
        resource_name: 'Flowtime',
    });
}
