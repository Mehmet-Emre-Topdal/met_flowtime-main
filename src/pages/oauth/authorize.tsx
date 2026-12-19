import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import { useAppSelector } from '@/hooks/storeHooks';
import { useDecideMcpAccessMutation, type McpAccessDecision } from '@/features/mcpAccess/api/mcpAccessApi';

const queryValue = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

const redirectHost = (redirectUri: string) => {
    try {
        return new URL(redirectUri).host;
    } catch {
        return redirectUri;
    }
};

export default function AuthorizeMcpAccessPage() {
    const router = useRouter();
    const { isAuthenticated, user } = useAppSelector((state) => state.auth);
    const [decideMcpAccess, { isLoading }] = useDecideMcpAccessMutation();
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    useEffect(() => {
        if (router.isReady && !isAuthenticated) {
            router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
        }
    }, [router, isAuthenticated]);

    if (!router.isReady || !isAuthenticated) return null;

    const redirectUri = queryValue(router.query.redirect_uri);
    const isValidRequest = queryValue(router.query.response_type) === 'code' && Boolean(queryValue(router.query.client_id)) && Boolean(redirectUri);

    const submitDecision = async (approved: boolean) => {
        setErrorMessage(null);
        const decision: McpAccessDecision = {
            clientId: queryValue(router.query.client_id),
            redirectUri,
            codeChallenge: queryValue(router.query.code_challenge),
            codeChallengeMethod: queryValue(router.query.code_challenge_method),
            state: queryValue(router.query.state) || null,
            resource: queryValue(router.query.resource) || null,
            approved,
        };
        try {
            const { redirectUrl } = await decideMcpAccess(decision).unwrap();
            window.location.assign(redirectUrl);
        } catch {
            setErrorMessage('Bu bağlantı isteği geçersiz veya süresi dolmuş. Bağlandığınız uygulama üzerinden tekrar deneyin.');
        }
    };

    return (
        <>
            <Head>
                <title>Flowtime erişimi</title>
            </Head>
            <main className="min-h-screen flex items-center justify-center bg-[#f4f4f7] p-4">
                <div className="w-full max-w-[420px] rounded-2xl border border-[#ececf2] bg-[#ffffff] p-6 shadow-[0_8px_30px_rgba(20,20,40,0.06)]">
                    <h1 className="text-lg font-bold text-[#1d1d22]">Bir uygulama Flowtime hesabına erişmek istiyor</h1>
                    <p className="mt-2 text-sm text-[#6b6b75]">
                        İzin verirsen bu uygulama <span className="font-semibold text-[#1d1d22]">{user?.email}</span> hesabındaki görevlerini, koleksiyonlarını ve GPS hedeflerini okuyabilir; görev ekleyip düzenleyebilir, tamamlayabilir ve silebilir; GPS hedeflerini oluşturup düzenleyebilir.
                    </p>
                    {isValidRequest ? (
                        <p className="mt-3 text-xs text-[#8a8a94]">Yönlendirilecek adres: {redirectHost(redirectUri)}</p>
                    ) : (
                        <p className="mt-3 text-sm text-[#c0392b]">Bağlantı isteği eksik bilgi içeriyor.</p>
                    )}
                    {errorMessage && <p className="mt-3 text-sm text-[#c0392b]">{errorMessage}</p>}
                    <div className="mt-6 flex justify-end gap-2">
                        <button
                            type="button"
                            disabled={isLoading || !isValidRequest}
                            onClick={() => submitDecision(false)}
                            className="px-4 py-2 rounded-lg border border-[#ededf2] text-sm text-[#5d5d68] hover:bg-[#f4f4f7] disabled:opacity-50"
                        >
                            Reddet
                        </button>
                        <button
                            type="button"
                            disabled={isLoading || !isValidRequest}
                            onClick={() => submitDecision(true)}
                            className="px-4 py-2 rounded-lg bg-[#7c6cd4] text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50"
                        >
                            İzin ver
                        </button>
                    </div>
                </div>
            </main>
        </>
    );
}
