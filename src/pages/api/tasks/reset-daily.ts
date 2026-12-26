import type { NextApiRequest, NextApiResponse } from 'next';
import { adminDb } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';
import { FieldValue } from 'firebase-admin/firestore';
import { parseStoredRepeat } from '@/types/task';
import { shouldResetRepeatingTask } from '@/features/kanban/utils/taskSchedule';
import { todayInUserTimeZone } from '@/utils/dateHelpers';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const userId = await verifyToken(req, res);
    if (!userId) return;

    try {
        const today = todayInUserTimeZone();

        const snapshot = await adminDb
            .collection('tasks')
            .where('userId', '==', userId)
            .where('isDaily', '==', true)
            .where('isArchived', '==', false)
            .get();

        const batch = adminDb.batch();
        let resetCount = 0;

        snapshot.docs.forEach(d => {
            const data = d.data();
            const { repeat, repeatDays, resetWeekly } = parseStoredRepeat(data);
            const lastResetDate = typeof data.lastResetDate === 'string' ? data.lastResetDate : '';
            if (shouldResetRepeatingTask({ repeat, repeatDays, resetWeekly, lastResetDate }, today)) {
                const progressReset = data.isNumeric ? { remainingCount: data.targetCount ?? null } : {};
                batch.update(d.ref, {
                    status: 'todo',
                    statusBeforeDone: null,
                    completedAt: null,
                    lastResetDate: today,
                    ...progressReset,
                    updatedAt: FieldValue.serverTimestamp(),
                });
                resetCount++;
            }
        });

        if (resetCount > 0) {
            await batch.commit();
        }

        return res.status(200).json({ resetCount });
    } catch (error) {
        console.error('[/api/tasks/reset-daily]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
