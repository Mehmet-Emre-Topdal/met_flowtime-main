import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import type { NextApiRequest } from 'next';
import { adminDb } from '@/lib/firebase-admin';

const AUTHORIZATION_CODE_LIFETIME_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_LIFETIME_SECONDS = 60 * 60;
const REFRESH_TOKEN_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;
const ALLOWED_REDIRECT_HOSTS = [
    'claude.ai',
    'claude.com',
    'gemini.google.com',
    'oauth-redirect.googleusercontent.com',
    'oauth-redirect-sandbox.googleusercontent.com',
    'vertexaisearch.cloud.google.com',
];
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

const clientsCollection = adminDb.collection('mcpOAuthClients');
const codesCollection = adminDb.collection('mcpOAuthCodes');
const tokensCollection = adminDb.collection('mcpOAuthTokens');

export const MCP_SCOPE = 'flowtime:tasks';

export interface McpTokenResponse {
    access_token: string;
    token_type: 'Bearer';
    expires_in: number;
    refresh_token: string;
    scope: string;
}

export interface AuthorizationRequest {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    codeChallengeMethod: string;
    state: string | null;
    resource: string | null;
}

export interface ClientCredentials {
    clientId: string;
    clientSecret: string | null;
}

export class OAuthRequestError extends Error {
    constructor(public readonly errorCode: string, message: string) {
        super(message);
    }
}

const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex');
const sha256Base64Url = (value: string) => createHash('sha256').update(value).digest('base64url');
const createSecret = () => randomBytes(32).toString('base64url');

export function publicOrigin(req: NextApiRequest) {
    const forwardedProto = req.headers['x-forwarded-proto'];
    const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0] ?? 'http';
    return `${protocol}://${req.headers.host}`;
}

export const mcpResourceUrl = (origin: string) => `${origin}/api/mcp`;

export function isAllowedRedirectUri(redirectUri: string) {
    try {
        const url = new URL(redirectUri);
        if (url.protocol === 'https:' && ALLOWED_REDIRECT_HOSTS.includes(url.hostname)) return true;
        return url.protocol === 'http:' && LOOPBACK_HOSTS.includes(url.hostname);
    } catch {
        return false;
    }
}

export async function registerClient(clientName: string, redirectUris: string[]) {
    const clientId = randomUUID();
    await clientsCollection.doc(clientId).set({ clientName, redirectUris, createdAt: new Date().toISOString() });
    return clientId;
}

export async function registerConfidentialClient(clientName: string, redirectUris: string[]) {
    const clientId = randomUUID();
    const clientSecret = createSecret();
    await clientsCollection.doc(clientId).set({ clientName, redirectUris, clientSecretHash: sha256Hex(clientSecret), createdAt: new Date().toISOString() });
    return { clientId, clientSecret };
}

async function readClient(clientId: string) {
    const client = clientId ? await clientsCollection.doc(clientId).get() : null;
    const data = client?.data();
    if (!data) throw new OAuthRequestError('invalid_client', 'Bilinmeyen istemci');
    return {
        redirectUris: Array.isArray(data.redirectUris) ? data.redirectUris.filter((uri): uri is string => typeof uri === 'string') : [],
        clientSecretHash: typeof data.clientSecretHash === 'string' ? data.clientSecretHash : null,
    };
}

const isMatchingSecret = (clientSecret: string, clientSecretHash: string) => {
    const expected = Buffer.from(clientSecretHash);
    const actual = Buffer.from(sha256Hex(clientSecret));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
};

async function authenticateClient({ clientId, clientSecret }: ClientCredentials) {
    const client = await readClient(clientId);
    if (client.clientSecretHash && (!clientSecret || !isMatchingSecret(clientSecret, client.clientSecretHash))) {
        throw new OAuthRequestError('invalid_client', 'İstemci kimliği veya sırrı hatalı');
    }
    return client;
}

export async function validateAuthorizationRequest(request: AuthorizationRequest) {
    const client = await readClient(request.clientId);
    if (!client.redirectUris.includes(request.redirectUri)) {
        throw new OAuthRequestError('invalid_request', 'redirect_uri bu istemci için kayıtlı değil');
    }
    const isPkceRequired = client.clientSecretHash === null || Boolean(request.codeChallenge);
    if (isPkceRequired && (request.codeChallengeMethod !== 'S256' || !request.codeChallenge)) {
        throw new OAuthRequestError('invalid_request', 'PKCE S256 zorunlu');
    }
}

export function buildRedirectUrl(redirectUri: string, params: Record<string, string | null>) {
    const url = new URL(redirectUri);
    Object.entries(params).forEach(([key, value]) => {
        if (value !== null) url.searchParams.set(key, value);
    });
    return url.toString();
}

export async function createAuthorizationCode(userId: string, request: AuthorizationRequest) {
    const code = createSecret();
    await codesCollection.doc(sha256Hex(code)).set({
        userId,
        clientId: request.clientId,
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge || null,
        resource: request.resource,
        expiresAt: Date.now() + AUTHORIZATION_CODE_LIFETIME_MS,
    });
    return code;
}

async function deleteExpiredOAuthRecords() {
    const now = Date.now();
    const [expiredCodes, expiredTokens] = await Promise.all([
        codesCollection.where('expiresAt', '<', now).limit(200).get(),
        tokensCollection.where('expiresAt', '<', now).limit(200).get(),
    ]);
    const batch = adminDb.batch();
    [...expiredCodes.docs, ...expiredTokens.docs].forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
}

async function issueTokens(userId: string, clientId: string): Promise<McpTokenResponse> {
    const accessToken = createSecret();
    const refreshToken = createSecret();
    const batch = adminDb.batch();
    batch.set(tokensCollection.doc(sha256Hex(accessToken)), {
        kind: 'access',
        userId,
        clientId,
        expiresAt: Date.now() + ACCESS_TOKEN_LIFETIME_SECONDS * 1000,
    });
    batch.set(tokensCollection.doc(sha256Hex(refreshToken)), {
        kind: 'refresh',
        userId,
        clientId,
        expiresAt: Date.now() + REFRESH_TOKEN_LIFETIME_MS,
    });
    await batch.commit();
    return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
        refresh_token: refreshToken,
        scope: MCP_SCOPE,
    };
}

export async function exchangeAuthorizationCode(code: string, credentials: ClientCredentials, redirectUri: string, codeVerifier: string | null) {
    const client = await authenticateClient(credentials);
    const clientId = credentials.clientId;
    const codeRef = codesCollection.doc(sha256Hex(code));
    const stored = await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(codeRef);
        if (snapshot.exists) transaction.delete(codeRef);
        return snapshot.data();
    });
    await deleteExpiredOAuthRecords();
    if (!stored || stored.expiresAt < Date.now()) throw new OAuthRequestError('invalid_grant', 'Kod geçersiz veya süresi dolmuş');
    if (stored.clientId !== clientId || stored.redirectUri !== redirectUri) {
        throw new OAuthRequestError('invalid_grant', 'Kod bu istemciye ait değil');
    }
    const isVerifiedWithoutPkce = !stored.codeChallenge && client.clientSecretHash !== null;
    if (!isVerifiedWithoutPkce && (!codeVerifier || sha256Base64Url(codeVerifier) !== stored.codeChallenge)) {
        throw new OAuthRequestError('invalid_grant', 'PKCE doğrulaması başarısız');
    }
    return issueTokens(stored.userId, clientId);
}

export async function exchangeRefreshToken(refreshToken: string, credentials: ClientCredentials) {
    await authenticateClient(credentials);
    const clientId = credentials.clientId;
    const tokenRef = tokensCollection.doc(sha256Hex(refreshToken));
    const stored = await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(tokenRef);
        if (snapshot.exists) transaction.delete(tokenRef);
        return snapshot.data();
    });
    if (!stored || stored.kind !== 'refresh' || stored.expiresAt < Date.now() || stored.clientId !== clientId) {
        throw new OAuthRequestError('invalid_grant', 'Yenileme anahtarı geçersiz');
    }
    return issueTokens(stored.userId, clientId);
}

export async function userIdForAccessToken(accessToken: string) {
    const snapshot = await tokensCollection.doc(sha256Hex(accessToken)).get();
    const stored = snapshot.data();
    if (stored && stored.expiresAt < Date.now()) await snapshot.ref.delete();
    if (!stored || stored.kind !== 'access' || stored.expiresAt < Date.now()) return null;
    return typeof stored.userId === 'string' ? stored.userId : null;
}
