import type { NextApiRequest, NextApiResponse } from 'next';
import { adminDb } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';
import { FieldValue } from 'firebase-admin/firestore';
import { findFirstCollectionId } from '@/lib/taskCollections';

const BATCH_WRITE_LIMIT = 450;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const userId = await verifyToken(req, res);
    if (!userId) return;

    try {
        const firstCollectionId = await findFirstCollectionId(userId);
        if (!firstCollectionId) return res.status(200).json({ assignedCount: 0 });

        const snapshot = await adminDb.collection('tasks').where('userId', '==', userId).get();
        const collectionlessTasks = snapshot.docs.filter(taskDoc => {
            const data = taskDoc.data();
            return !data.gpsId && !data.collectionId;
        });

        for (let start = 0; start < collectionlessTasks.length; start += BATCH_WRITE_LIMIT) {
            const batch = adminDb.batch();
            collectionlessTasks.slice(start, start + BATCH_WRITE_LIMIT).forEach(taskDoc => {
                batch.update(taskDoc.ref, { collectionId: firstCollectionId, updatedAt: FieldValue.serverTimestamp() });
            });
            await batch.commit();
        }

        return res.status(200).json({ assignedCount: collectionlessTasks.length });
    } catch (error) {
        console.error('[/api/tasks/assign-collections]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
