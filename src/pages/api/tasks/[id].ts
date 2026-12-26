import type { NextApiRequest, NextApiResponse } from 'next';
import { adminDb } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';
import { FieldValue } from 'firebase-admin/firestore';
import { TASK_DATE_PATTERN, TASK_REPEAT_VALUES, normalizeRepeatDays, parseStoredRepeat, type TaskRepeat, type TaskStatus } from '@/types/task';
import { todayInUserTimeZone } from '@/utils/dateHelpers';
import { isUserCollection } from '@/lib/taskCollections';

interface TaskUpdateBody {
    title?: string;
    description?: string;
    isDaily?: boolean;
    repeat?: TaskRepeat | null;
    repeatDays?: number[];
    resetWeekly?: boolean;
    status?: TaskStatus;
    additionalMinutes?: number;
    order?: number;
    isNumeric?: boolean;
    targetCount?: number | null;
    remainingCount?: number | null;
    collectionId?: string | null;
    date?: string | null;
    dayOrder?: number | null;
}

async function handlePut(userId: string, taskId: string, req: NextApiRequest, res: NextApiResponse) {
    const taskRef = adminDb.collection('tasks').doc(taskId);
    const snap = await taskRef.get();

    if (!snap.exists || snap.data()?.userId !== userId) {
        return res.status(404).json({ error: 'Task not found' });
    }

    const body = req.body as TaskUpdateBody;
    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

    if (body.title !== undefined) updates.title = body.title;
    if (body.description !== undefined) updates.description = body.description;
    if (body.isDaily !== undefined) updates.isDaily = body.isDaily;
    if (body.repeat !== undefined || body.resetWeekly !== undefined) {
        const existingData = snap.data() ?? {};
        const previous = parseStoredRepeat(existingData);
        const nextRepeat = body.repeat !== undefined ? body.repeat : previous.repeat;
        if (nextRepeat !== null && !TASK_REPEAT_VALUES.includes(nextRepeat)) {
            return res.status(400).json({ error: 'invalid repeat' });
        }
        const nextRepeatDays = nextRepeat === 'weekly'
            ? normalizeRepeatDays(body.repeatDays !== undefined ? body.repeatDays : previous.repeatDays)
            : [];
        if (nextRepeat === 'weekly' && nextRepeatDays.length === 0) {
            return res.status(400).json({ error: 'repeatDays is required' });
        }
        const nextResetWeekly = body.resetWeekly !== undefined ? body.resetWeekly === true : previous.resetWeekly;
        const nextIsRepeating = nextRepeat !== null || nextResetWeekly;
        const wasRepeating = existingData.isDaily === true;
        const scheduleChanged =
            !wasRepeating ||
            previous.repeat !== nextRepeat ||
            previous.resetWeekly !== nextResetWeekly ||
            previous.repeatDays.join(',') !== nextRepeatDays.join(',');
        updates.repeat = nextRepeat;
        updates.repeatDays = nextRepeatDays;
        updates.resetWeekly = nextResetWeekly;
        updates.isDaily = nextIsRepeating;
        if (nextIsRepeating && scheduleChanged) updates.lastResetDate = todayInUserTimeZone();
    }
    if (body.order !== undefined) updates.order = body.order;
    if (body.isNumeric !== undefined) updates.isNumeric = body.isNumeric;
    if (body.targetCount !== undefined) updates.targetCount = body.targetCount;
    if (body.remainingCount !== undefined) updates.remainingCount = body.remainingCount;
    if (body.collectionId !== undefined && !snap.data()?.gpsId) {
        if (!body.collectionId || !(await isUserCollection(userId, body.collectionId))) {
            return res.status(400).json({ error: 'collection is required' });
        }
        updates.collectionId = body.collectionId;
    }
    if (body.date !== undefined) {
        if (body.date !== null && !TASK_DATE_PATTERN.test(body.date)) {
            return res.status(400).json({ error: 'invalid date' });
        }
        updates.date = body.date;
        if (body.dayOrder === undefined && body.date !== (snap.data()?.date ?? null)) updates.dayOrder = null;
    }
    if (body.dayOrder !== undefined) {
        if (body.dayOrder !== null && !Number.isFinite(body.dayOrder)) {
            return res.status(400).json({ error: 'invalid dayOrder' });
        }
        updates.dayOrder = body.dayOrder;
    }

    if (body.status !== undefined) {
        const currentStatus = snap.data()?.status;
        updates.status = body.status;
        updates.completedAt = body.status === 'done' ? new Date().toISOString() : null;
        if (body.status === 'done' && currentStatus !== 'done') updates.statusBeforeDone = currentStatus ?? null;
        if (body.status !== 'done') updates.statusBeforeDone = null;
    }

    if (body.additionalMinutes !== undefined) {
        updates.totalFocusedTime = FieldValue.increment(body.additionalMinutes);
    }

    await taskRef.update(updates);
    return res.status(200).json({ success: true });
}

async function handleDelete(userId: string, taskId: string, res: NextApiResponse) {
    const taskRef = adminDb.collection('tasks').doc(taskId);
    const snap = await taskRef.get();

    if (!snap.exists || snap.data()?.userId !== userId) {
        return res.status(404).json({ error: 'Task not found' });
    }

    await taskRef.delete();
    return res.status(200).json({ success: true });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const userId = await verifyToken(req, res);
    if (!userId) return;

    const taskId = req.query.id as string;

    try {
        if (req.method === 'PUT') return await handlePut(userId, taskId, req, res);
        if (req.method === 'DELETE') return await handleDelete(userId, taskId, res);
        return res.status(405).json({ error: 'Method not allowed' });
    } catch (error) {
        console.error('[/api/tasks/[id]]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
