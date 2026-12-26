import { FieldValue, type DocumentData, type WriteBatch } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { DONE_STATUS, TODO_STATUS, normalizeRepeatDays, parseStoredRepeat, type TaskRepeat } from '@/types/task';
import { isRepeatingTask, isSameRepeatCycle, taskRepeatsOn } from '@/features/kanban/utils/taskSchedule';
import { DEFAULT_BOARD_COLUMNS, type BoardColumn } from '@/types/config';
import { COLLECTION_PALETTE } from '@/types/collection';

const USER_TIME_ZONE = 'Europe/Istanbul';
const DEFAULT_COLLECTION_NAME = 'genel';

export interface FlowtimeCollection {
    id: string;
    name: string;
    hiddenFromAgenda: boolean;
    columns: { id: string; title: string }[];
}

export interface FlowtimeTask {
    id: string;
    title: string;
    description: string;
    collectionId: string | null;
    collectionName: string | null;
    status: string;
    isDone: boolean;
    date: string | null;
    repeat: TaskRepeat | null;
    repeatDays: number[];
    resetWeekly: boolean;
    targetCount: number | null;
    remainingCount: number | null;
}

export interface TaskListFilter {
    collectionIds?: string[];
    search?: string;
    date?: string;
    excludeAgendaHidden?: boolean;
    includeDone: boolean;
}

export interface TaskCreateFields {
    title: string;
    description: string;
    collectionId: string;
    date: string | null;
    repeat: TaskRepeat | null;
    repeatDays: number[];
    resetWeekly: boolean;
    targetCount: number | null;
}

export interface TaskUpdateFields {
    title?: string;
    description?: string;
    collectionId?: string;
    date?: string | null;
    repeat?: TaskRepeat | null;
    repeatDays?: number[];
    resetWeekly?: boolean;
    targetCount?: number | null;
    status?: string;
}

export class FlowtimeToolError extends Error {}

export const todayInUserTimeZone = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: USER_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const normalizeName = (name: string) => name.trim().toLocaleLowerCase('tr');

const columnTitle = (column: BoardColumn) => {
    if (column.title) return column.title;
    if (column.id === TODO_STATUS) return 'Yapılacak';
    if (column.id === 'inprogress') return 'Devam Ediyor';
    if (column.id === DONE_STATUS) return 'Tamamlandı';
    return column.id;
};

const toCollection = (id: string, data: DocumentData): FlowtimeCollection => {
    const columns: BoardColumn[] = Array.isArray(data.boardColumns) && data.boardColumns.length > 0 ? data.boardColumns : DEFAULT_BOARD_COLUMNS;
    return {
        id,
        name: data.name,
        hiddenFromAgenda: data.hiddenFromAgenda === true,
        columns: columns.map((column) => ({ id: column.id, title: columnTitle(column) })),
    };
};

const isNumericTaskComplete = (data: DocumentData) =>
    data.isNumeric === true && typeof data.remainingCount === 'number' && data.remainingCount <= 0;

const toTask = (id: string, data: DocumentData, collectionsById: Map<string, FlowtimeCollection>): FlowtimeTask => {
    const { repeat, repeatDays, resetWeekly } = parseStoredRepeat(data);
    const collectionId = typeof data.collectionId === 'string' ? data.collectionId : null;
    return {
        id,
        title: data.title ?? '',
        description: data.description ?? '',
        collectionId,
        collectionName: collectionId ? collectionsById.get(collectionId)?.name ?? null : null,
        status: data.status ?? TODO_STATUS,
        isDone: data.status === DONE_STATUS || isNumericTaskComplete(data),
        date: typeof data.date === 'string' ? data.date : null,
        repeat,
        repeatDays,
        resetWeekly,
        targetCount: data.isNumeric ? data.targetCount ?? null : null,
        remainingCount: data.isNumeric ? data.remainingCount ?? null : null,
    };
};

const isTaskOnDate = (task: FlowtimeTask, dateKey: string, todayKey: string) => {
    if (isRepeatingTask(task)) return dateKey >= todayKey && taskRepeatsOn(task, dateKey);
    if (task.date === dateKey) return true;
    return dateKey === todayKey && task.date !== null && task.date < todayKey && !task.isDone;
};

export async function listCollections(userId: string): Promise<FlowtimeCollection[]> {
    const snapshot = await adminDb.collection('collections').where('userId', '==', userId).orderBy('order', 'asc').get();
    return snapshot.docs.map((doc) => toCollection(doc.id, doc.data()));
}

export async function resolveCollectionId(userId: string, collectionNameOrId: string | undefined): Promise<string> {
    const collections = await listCollections(userId);
    if (!collectionNameOrId) {
        const defaultCollection = collections.find((collection) => normalizeName(collection.name) === DEFAULT_COLLECTION_NAME) ?? collections[0];
        if (!defaultCollection) throw new FlowtimeToolError('Hiç koleksiyon yok. Önce Flowtime uygulamasında bir koleksiyon oluşturun.');
        return defaultCollection.id;
    }
    const wanted = normalizeName(collectionNameOrId);
    const match = collections.find((collection) => collection.id === collectionNameOrId || normalizeName(collection.name) === wanted);
    if (!match) {
        throw new FlowtimeToolError(`"${collectionNameOrId}" adında koleksiyon yok. Mevcut koleksiyonlar: ${collections.map((collection) => collection.name).join(', ')}`);
    }
    return match.id;
}

const MAX_RANGE_DAYS = 62;

const addDaysToDateKey = (dateKey: string, days: number) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

export async function listTasksByDay(userId: string, fromDate: string, toDate: string, filter: Omit<TaskListFilter, 'date'>) {
    if (toDate < fromDate) throw new FlowtimeToolError('Bitiş tarihi başlangıçtan önce olamaz.');
    const dateKeys: string[] = [];
    for (let dateKey = fromDate; dateKey <= toDate; dateKey = addDaysToDateKey(dateKey, 1)) {
        dateKeys.push(dateKey);
        if (dateKeys.length > MAX_RANGE_DAYS) throw new FlowtimeToolError(`En fazla ${MAX_RANGE_DAYS} günlük aralık istenebilir.`);
    }
    const tasks = await listTasks(userId, { ...filter, excludeAgendaHidden: !filter.collectionIds, includeDone: true });
    const todayKey = todayInUserTimeZone();
    return dateKeys.map((dateKey) => ({
        date: dateKey,
        tasks: tasks
            .filter((task) => isTaskOnDate(task, dateKey, todayKey))
            .map((task) => (isRepeatingTask(task) && !isSameRepeatCycle(task, dateKey, todayKey) ? { ...task, isDone: false } : task))
            .filter((task) => filter.includeDone || !task.isDone),
    }));
}

export async function listTasks(userId: string, filter: TaskListFilter): Promise<FlowtimeTask[]> {
    const [collections, snapshot] = await Promise.all([
        listCollections(userId),
        adminDb.collection('tasks').where('userId', '==', userId).orderBy('order', 'asc').get(),
    ]);
    const collectionsById = new Map(collections.map((collection) => [collection.id, collection]));
    const todayKey = todayInUserTimeZone();
    const search = filter.search ? normalizeName(filter.search) : null;

    return snapshot.docs
        .filter((doc) => doc.data().isArchived !== true && !doc.data().gpsId)
        .map((doc) => toTask(doc.id, doc.data(), collectionsById))
        .filter((task) => !filter.collectionIds || (task.collectionId !== null && filter.collectionIds.includes(task.collectionId)))
        .filter((task) => !filter.excludeAgendaHidden || !(task.collectionId && collectionsById.get(task.collectionId)?.hiddenFromAgenda))
        .filter((task) => !search || normalizeName(task.title).includes(search) || normalizeName(task.description).includes(search))
        .filter((task) => !filter.date || isTaskOnDate(task, filter.date, todayKey))
        .filter((task) => filter.includeDone || !task.isDone);
}

async function readOwnedTask(userId: string, taskId: string) {
    const taskRef = adminDb.collection('tasks').doc(taskId);
    const snapshot = await taskRef.get();
    const data = snapshot.data();
    if (!snapshot.exists || !data || data.userId !== userId || data.isArchived === true) {
        throw new FlowtimeToolError(`${taskId} kimlikli görev bulunamadı. Önce list_tasks ile doğru kimliği bulun.`);
    }
    return { taskRef, data };
}

async function readTaskForResponse(userId: string, taskId: string) {
    const [collections, snapshot] = await Promise.all([listCollections(userId), adminDb.collection('tasks').doc(taskId).get()]);
    return toTask(taskId, snapshot.data() ?? {}, new Map(collections.map((collection) => [collection.id, collection])));
}

const validatedRepeatDays = (repeat: TaskRepeat | null, repeatDays: number[] | undefined) => {
    const days = repeat === 'weekly' ? normalizeRepeatDays(repeatDays) : [];
    if (repeat === 'weekly' && days.length === 0) {
        throw new FlowtimeToolError('repeat "weekly" için en az bir gün (repeatDays) gerekli.');
    }
    return days;
};

export async function createTask(userId: string, fields: TaskCreateFields): Promise<FlowtimeTask> {
    const repeatDays = validatedRepeatDays(fields.repeat, fields.repeatDays);
    const isRepeating = fields.repeat !== null || fields.resetWeekly;
    const isNumeric = fields.targetCount !== null;
    const existingTaskCount = (await adminDb.collection('tasks').where('userId', '==', userId).count().get()).data().count;

    const docRef = await adminDb.collection('tasks').add({
        userId,
        title: fields.title,
        description: fields.description,
        status: TODO_STATUS,
        order: existingTaskCount,
        totalFocusedTime: 0,
        isArchived: false,
        isDaily: isRepeating,
        repeat: fields.repeat,
        repeatDays,
        resetWeekly: fields.resetWeekly,
        lastResetDate: isRepeating ? todayInUserTimeZone() : '',
        isNumeric,
        targetCount: fields.targetCount,
        remainingCount: fields.targetCount,
        gpsId: null,
        majorMoveId: null,
        collectionId: fields.collectionId,
        date: fields.date,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });

    return readTaskForResponse(userId, docRef.id);
}

const statusChangeFields = (currentStatus: string | undefined, nextStatus: string) => ({
    status: nextStatus,
    completedAt: nextStatus === DONE_STATUS ? new Date().toISOString() : null,
    statusBeforeDone: nextStatus === DONE_STATUS ? (currentStatus === DONE_STATUS ? null : currentStatus ?? null) : null,
});

export async function updateTask(userId: string, taskId: string, fields: TaskUpdateFields): Promise<FlowtimeTask> {
    const { taskRef, data } = await readOwnedTask(userId, taskId);
    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };

    if (fields.title !== undefined) updates.title = fields.title;
    if (fields.description !== undefined) updates.description = fields.description;
    if (fields.collectionId !== undefined) updates.collectionId = fields.collectionId;
    if (fields.date !== undefined) {
        updates.date = fields.date;
        if (fields.date !== (data.date ?? null)) updates.dayOrder = null;
    }
    if (fields.repeat !== undefined || fields.resetWeekly !== undefined) {
        const previous = parseStoredRepeat(data);
        const nextRepeat = fields.repeat !== undefined ? fields.repeat : previous.repeat;
        const nextRepeatDays = validatedRepeatDays(nextRepeat, fields.repeatDays ?? previous.repeatDays);
        const nextResetWeekly = fields.resetWeekly !== undefined ? fields.resetWeekly : previous.resetWeekly;
        const nextIsRepeating = nextRepeat !== null || nextResetWeekly;
        const scheduleChanged =
            data.isDaily !== true ||
            previous.repeat !== nextRepeat ||
            previous.resetWeekly !== nextResetWeekly ||
            previous.repeatDays.join(',') !== nextRepeatDays.join(',');
        updates.repeat = nextRepeat;
        updates.repeatDays = nextRepeatDays;
        updates.resetWeekly = nextResetWeekly;
        updates.isDaily = nextIsRepeating;
        if (nextIsRepeating && scheduleChanged) updates.lastResetDate = todayInUserTimeZone();
    }
    if (fields.targetCount !== undefined) {
        updates.isNumeric = fields.targetCount !== null;
        updates.targetCount = fields.targetCount;
        updates.remainingCount = fields.targetCount;
        if (fields.targetCount !== null && fields.status === undefined && data.status === DONE_STATUS) {
            Object.assign(updates, statusChangeFields(data.status, data.statusBeforeDone ?? TODO_STATUS));
        }
    }
    if (fields.status !== undefined) {
        const targetCollectionId = fields.collectionId ?? data.collectionId;
        const collection = targetCollectionId ? (await listCollections(userId)).find((item) => item.id === targetCollectionId) : undefined;
        const validStatuses = (collection?.columns ?? DEFAULT_BOARD_COLUMNS).map((column) => column.id);
        if (!validStatuses.includes(fields.status)) {
            throw new FlowtimeToolError(`Geçersiz durum "${fields.status}". Bu koleksiyonda geçerli durumlar: ${validStatuses.join(', ')}`);
        }
        Object.assign(updates, statusChangeFields(data.status, fields.status));
        if (data.isNumeric === true && fields.targetCount === undefined) {
            if (fields.status === DONE_STATUS) updates.remainingCount = 0;
            else if (isNumericTaskComplete(data)) updates.remainingCount = data.targetCount ?? null;
        }
    }

    await taskRef.update(updates);
    return readTaskForResponse(userId, taskId);
}

export async function setTaskDone(userId: string, taskId: string, done: boolean): Promise<FlowtimeTask> {
    const { taskRef, data } = await readOwnedTask(userId, taskId);
    const nextStatus = done ? DONE_STATUS : data.statusBeforeDone ?? TODO_STATUS;
    const numericReset = !done && data.isNumeric && typeof data.remainingCount === 'number' && data.remainingCount <= 0
        ? { remainingCount: data.targetCount ?? null }
        : {};
    const numericComplete = done && data.isNumeric ? { remainingCount: 0 } : {};
    await taskRef.update({
        ...statusChangeFields(data.status, nextStatus),
        ...numericReset,
        ...numericComplete,
        updatedAt: FieldValue.serverTimestamp(),
    });
    return readTaskForResponse(userId, taskId);
}

const BATCH_WRITE_LIMIT = 450;

async function commitInChunks(writes: ((batch: WriteBatch) => void)[]) {
    for (let start = 0; start < writes.length; start += BATCH_WRITE_LIMIT) {
        const batch = adminDb.batch();
        writes.slice(start, start + BATCH_WRITE_LIMIT).forEach((write) => write(batch));
        await batch.commit();
    }
}

export interface CountChangeResult {
    task: FlowtimeTask;
    requestedChange: number;
    appliedChange: number;
    note?: string;
}

export async function changeRemainingCount(userId: string, taskId: string, change: number): Promise<CountChangeResult> {
    const taskRef = adminDb.collection('tasks').doc(taskId);
    const { target, current, unclamped, next } = await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(taskRef);
        const data = snapshot.data();
        if (!snapshot.exists || !data || data.userId !== userId || data.isArchived === true) {
            throw new FlowtimeToolError(`${taskId} kimlikli görev bulunamadı. Önce list_tasks ile doğru kimliği bulun.`);
        }
        if (data.isNumeric !== true) {
            throw new FlowtimeToolError('Bu görevin sayacı yok. Sayaç eklemek için update_task ile targetCount verin.');
        }
        const targetCount = typeof data.targetCount === 'number' ? data.targetCount : 0;
        const currentRemaining = typeof data.remainingCount === 'number' ? data.remainingCount : targetCount;
        const requestedRemaining = currentRemaining + change;
        const nextRemaining = targetCount > 0 ? Math.min(targetCount, Math.max(0, requestedRemaining)) : Math.max(0, requestedRemaining);
        const isNowComplete = nextRemaining <= 0;
        const statusFields = isNowComplete && data.status !== DONE_STATUS
            ? statusChangeFields(data.status, DONE_STATUS)
            : !isNowComplete && data.status === DONE_STATUS
                ? statusChangeFields(data.status, data.statusBeforeDone ?? TODO_STATUS)
                : {};
        transaction.update(taskRef, { remainingCount: nextRemaining, ...statusFields, updatedAt: FieldValue.serverTimestamp() });
        return { target: targetCount, current: currentRemaining, unclamped: requestedRemaining, next: nextRemaining };
    });
    const note = unclamped < 0
        ? `Kalan sayı 0'ın altına inemez. Kalan ${current} idi, ${Math.abs(change)} istendi; kalan 0 yapıldı ve görev tamamlandı.`
        : target > 0 && unclamped > target
            ? `Kalan sayı hedef adedi (${target}) geçemez; kalan ${next} yapıldı. Daha fazlası için önce update_task ile targetCount artırılmalı.`
            : undefined;
    return { task: await readTaskForResponse(userId, taskId), requestedChange: change, appliedChange: next - current, note };
}

export async function deleteTask(userId: string, taskId: string): Promise<{ id: string; title: string }> {
    const { taskRef, data } = await readOwnedTask(userId, taskId);
    await taskRef.delete();
    return { id: taskId, title: data.title ?? '' };
}

export async function archiveTasks(userId: string, taskIds: string[]) {
    const ownedTasks = await Promise.all(taskIds.map((taskId) => readOwnedTask(userId, taskId)));
    await commitInChunks(ownedTasks.map(({ taskRef }) => (batch) => batch.update(taskRef, { isArchived: true, updatedAt: FieldValue.serverTimestamp() })));
    return ownedTasks.map(({ taskRef, data }) => ({ id: taskRef.id, title: data.title ?? '' }));
}

async function readOwnedCollection(userId: string, collectionId: string) {
    const collectionRef = adminDb.collection('collections').doc(collectionId);
    const snapshot = await collectionRef.get();
    const data = snapshot.data();
    if (!snapshot.exists || !data || data.userId !== userId) throw new FlowtimeToolError('Koleksiyon bulunamadı.');
    return { collectionRef, data };
}

export async function createCollection(userId: string, name: string): Promise<FlowtimeCollection> {
    const collections = await listCollections(userId);
    if (collections.some((collection) => normalizeName(collection.name) === normalizeName(name))) {
        throw new FlowtimeToolError(`"${name}" adında bir koleksiyon zaten var.`);
    }
    const docRef = await adminDb.collection('collections').add({
        userId,
        name: name.trim(),
        color: COLLECTION_PALETTE[collections.length % COLLECTION_PALETTE.length],
        order: collections.length,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    return toCollection(docRef.id, (await docRef.get()).data() ?? {});
}

export async function updateCollection(userId: string, collectionId: string, fields: { name?: string; hiddenFromAgenda?: boolean }) {
    const { collectionRef } = await readOwnedCollection(userId, collectionId);
    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (fields.name !== undefined) {
        const collections = await listCollections(userId);
        if (collections.some((collection) => collection.id !== collectionId && normalizeName(collection.name) === normalizeName(fields.name ?? ''))) {
            throw new FlowtimeToolError(`"${fields.name}" adında bir koleksiyon zaten var.`);
        }
        updates.name = fields.name.trim();
    }
    if (fields.hiddenFromAgenda !== undefined) updates.hiddenFromAgenda = fields.hiddenFromAgenda;
    await collectionRef.update(updates);
    return toCollection(collectionId, (await collectionRef.get()).data() ?? {});
}

export async function deleteCollection(userId: string, collectionId: string) {
    const { collectionRef, data } = await readOwnedCollection(userId, collectionId);
    const linkedTasks = await adminDb.collection('tasks').where('userId', '==', userId).where('collectionId', '==', collectionId).get();
    await commitInChunks(linkedTasks.docs.map((doc) => (batch) => batch.delete(doc.ref)));
    await collectionRef.delete();
    return { name: data.name, deletedTaskCount: linkedTasks.size };
}
