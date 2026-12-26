import type { NextApiRequest, NextApiResponse } from 'next';
import { adminDb } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { TASK_DATE_PATTERN, TASK_REPEAT_VALUES, normalizeRepeatDays, parseStoredRepeat, type TaskDto, type TaskCreateInput } from '@/types/task';
import { parseFirestoreTimestamp } from '@/lib/firestoreHelpers';
import { todayInUserTimeZone } from '@/utils/dateHelpers';
import { resolveTaskCollectionId } from '@/lib/taskCollections';

const toISO = (val: Timestamp | string | undefined): string =>
    val ? parseFirestoreTimestamp(val).toISOString() : '';

async function handleGet(userId: string, res: NextApiResponse) {
    const snapshot = await adminDb
        .collection('tasks')
        .where('userId', '==', userId)
        .orderBy('order', 'asc')
        .get();

    const tasks: TaskDto[] = snapshot.docs
        .map(d => {
            const data = d.data();
            const { repeat, repeatDays, resetWeekly } = parseStoredRepeat(data);
            return {
                id: d.id,
                userId: data.userId,
                title: data.title,
                description: data.description,
                status: data.status,
                statusBeforeDone: typeof data.statusBeforeDone === 'string' ? data.statusBeforeDone : null,
                totalFocusedTime: data.totalFocusedTime,
                order: data.order,
                isArchived: data.isArchived,
                isDaily: data.isDaily,
                repeat,
                repeatDays,
                resetWeekly,
                lastResetDate: data.lastResetDate ?? '',
                isNumeric: data.isNumeric ?? false,
                targetCount: data.targetCount ?? null,
                remainingCount: data.remainingCount ?? null,
                gpsId: data.gpsId ?? null,
                majorMoveId: data.majorMoveId ?? null,
                collectionId: data.collectionId ?? null,
                date: typeof data.date === 'string' ? data.date : null,
                dayOrder: typeof data.dayOrder === 'number' ? data.dayOrder : null,
                createdAt: toISO(data.createdAt),
                updatedAt: toISO(data.updatedAt),
                completedAt: data.completedAt ?? null,
            };
        })
        .filter(t => !t.isArchived);

    return res.status(200).json({ tasks });
}

async function handlePost(userId: string, req: NextApiRequest, res: NextApiResponse) {
    const { task, order } = req.body as { task: TaskCreateInput; order: number };

    if (!task?.title) {
        return res.status(400).json({ error: 'title is required' });
    }

    const isGpsTask = Boolean(task.gpsId);
    const collectionId = isGpsTask ? null : await resolveTaskCollectionId(userId, task.collectionId);
    if (!isGpsTask && !collectionId) {
        return res.status(400).json({ error: 'collection is required' });
    }

    const today = todayInUserTimeZone();

    const resetWeekly = task.resetWeekly === true;
    const repeat = task.repeat && TASK_REPEAT_VALUES.includes(task.repeat) ? task.repeat : task.isDaily && !resetWeekly ? 'daily' : null;
    const repeatDays = repeat === 'weekly' ? normalizeRepeatDays(task.repeatDays) : [];
    if (repeat === 'weekly' && repeatDays.length === 0) {
        return res.status(400).json({ error: 'repeatDays is required' });
    }
    const isRepeating = repeat !== null || resetWeekly;
    const isNumeric = task.isNumeric ?? false;
    const targetCount = isNumeric ? (task.targetCount ?? null) : null;

    const docRef = await adminDb.collection('tasks').add({
        ...task,
        userId,
        order,
        totalFocusedTime: 0,
        isArchived: false,
        isDaily: isRepeating,
        repeat,
        repeatDays,
        resetWeekly,
        lastResetDate: isRepeating ? today : '',
        isNumeric,
        targetCount,
        remainingCount: isNumeric ? targetCount : null,
        gpsId: task.gpsId ?? null,
        majorMoveId: task.majorMoveId ?? null,
        collectionId,
        date: task.date && TASK_DATE_PATTERN.test(task.date) ? task.date : null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });

    return res.status(201).json({ success: true, id: docRef.id });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const userId = await verifyToken(req, res);
    if (!userId) return;

    try {
        if (req.method === 'GET') return await handleGet(userId, res);
        if (req.method === 'POST') return await handlePost(userId, req, res);
        return res.status(405).json({ error: 'Method not allowed' });
    } catch (error) {
        console.error('[/api/tasks]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
