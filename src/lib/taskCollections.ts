import { adminDb } from '@/lib/firebase-admin';

export async function findFirstCollectionId(userId: string): Promise<string | null> {
    const snapshot = await adminDb
        .collection('collections')
        .where('userId', '==', userId)
        .orderBy('order', 'asc')
        .limit(1)
        .get();
    return snapshot.docs[0]?.id ?? null;
}

export async function isUserCollection(userId: string, collectionId: string): Promise<boolean> {
    const snap = await adminDb.collection('collections').doc(collectionId).get();
    return snap.exists && snap.data()?.userId === userId;
}

export async function resolveTaskCollectionId(userId: string, requestedCollectionId: string | null | undefined): Promise<string | null> {
    if (requestedCollectionId && (await isUserCollection(userId, requestedCollectionId))) return requestedCollectionId;
    return findFirstCollectionId(userId);
}
