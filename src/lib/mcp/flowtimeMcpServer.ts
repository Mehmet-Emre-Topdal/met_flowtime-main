import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
    FlowtimeToolError,
    archiveTasks,
    changeRemainingCount,
    createCollection,
    createTask,
    deleteCollection,
    deleteTask,
    listCollections,
    listTasks,
    listTasksByDay,
    resolveCollectionId,
    setTaskDone,
    todayInUserTimeZone,
    updateCollection,
    updateTask,
} from '@/lib/mcp/flowtimeTaskStore';

const isRealCalendarDate = (dateKey: string) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === dateKey;
};
const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarih YYYY-MM-DD biçiminde olmalı').refine(isRealCalendarDate, 'Böyle bir tarih yok');
const repeatSchema = z.enum(['daily', 'weekdays', 'weekly']);
const repeatDaysSchema = z.array(z.number().int().min(0).max(6));
const taskIdSchema = z.string().min(1).describe('Görevin kimliği (list_tasks sonucundaki id)');

const SERVER_INSTRUCTIONS = [
    'Flowtime, kullanıcının kişisel görev uygulamasıdır. Görevler koleksiyonlara (Genel, Yemek, İş gibi) aittir.',
    'Bir görevi değiştirmeden veya silmeden önce list_tasks ile doğru görevi ve id değerini bul; birden çok görev eşleşirse kullanıcıya hangisi olduğunu sor.',
    'Koleksiyon belirtilmezse yeni görevler Genel koleksiyonuna eklenir.',
    'Tarihler kullanıcının saat dilimine (Europe/Istanbul) göre YYYY-MM-DD biçimindedir.',
    'repeatDays günleri 0=Pazar, 1=Pazartesi, ... 6=Cumartesi olarak numaralanır.',
].join(' ');

const jsonResult = (value: unknown): CallToolResult => ({
    content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
});

const runTool = async (action: () => Promise<unknown>): Promise<CallToolResult> => {
    try {
        return jsonResult(await action());
    } catch (error) {
        if (error instanceof FlowtimeToolError) {
            return { isError: true, content: [{ type: 'text', text: error.message }] };
        }
        throw error;
    }
};

const resolveDateKey = (date: string | undefined) => (date === 'today' ? todayInUserTimeZone() : date);

export function createFlowtimeMcpServer(userId: string) {
    const server = new McpServer({ name: 'flowtime', version: '1.0.0' }, { instructions: SERVER_INSTRUCTIONS });

    server.registerTool(
        'list_collections',
        {
            title: 'Koleksiyonları listele',
            description: 'Kullanıcının koleksiyonlarını ve her koleksiyonun pano sütunlarını (durum kimlikleri) listeler.',
            annotations: { readOnlyHint: true },
        },
        () => runTool(() => listCollections(userId)),
    );

    server.registerTool(
        'list_tasks',
        {
            title: 'Görevleri listele',
            description: 'Görevleri listeler. Bir veya birden çok koleksiyona, metin aramasına veya güne göre filtrelenebilir; her görevde collectionName bulunur, birden çok koleksiyon istendiğinde sonucu koleksiyonlara göre grupla. Varsayılan olarak tamamlanmış görevler gizlenir. date="today" bugünün görevlerini (tekrarlayanlar ve gecikmişler dahil) verir.',
            inputSchema: {
                collections: z.array(z.string()).optional().describe('Koleksiyon adları veya id listesi, ör. ["Yemek", "Genel"]'),
                search: z.string().optional().describe('Başlık veya açıklamada aranacak metin'),
                date: z.union([z.literal('today'), dateKeySchema]).optional().describe('"today" veya YYYY-MM-DD: o güne düşen görevler'),
                includeDone: z.boolean().optional().describe('Tamamlanmış görevleri de getir'),
            },
            annotations: { readOnlyHint: true },
        },
        ({ collections, search, date, includeDone }) =>
            runTool(async () => listTasks(userId, {
                collectionIds: collections?.length
                    ? await Promise.all(collections.map((collection) => resolveCollectionId(userId, collection)))
                    : undefined,
                search,
                date: resolveDateKey(date),
                includeDone: includeDone ?? false,
            })),
    );

    server.registerTool(
        'list_tasks_by_day',
        {
            title: 'Tarih aralığındaki görevler',
            description: 'Bir tarih aralığındaki görevleri gün gün gruplanmış getirir (Ajanda gibi): o güne planlanmış görevler ve o gün tekrarlayan görevler. Tek gün için fromDate ile toDate aynı verilir. En fazla 62 gün.',
            inputSchema: {
                fromDate: z.union([z.literal('today'), dateKeySchema]).describe('Başlangıç: "today" veya YYYY-MM-DD'),
                toDate: z.union([z.literal('today'), dateKeySchema]).describe('Bitiş (dahil): "today" veya YYYY-MM-DD'),
                collections: z.array(z.string()).optional().describe('Koleksiyon adları veya id listesi'),
                includeDone: z.boolean().optional().describe('Tamamlanmış planlı görevleri de getir'),
            },
            annotations: { readOnlyHint: true },
        },
        ({ fromDate, toDate, collections, includeDone }) =>
            runTool(async () => listTasksByDay(userId, resolveDateKey(fromDate) ?? fromDate, resolveDateKey(toDate) ?? toDate, {
                collectionIds: collections?.length
                    ? await Promise.all(collections.map((collection) => resolveCollectionId(userId, collection)))
                    : undefined,
                includeDone: includeDone ?? false,
            })),
    );

    server.registerTool(
        'create_task',
        {
            title: 'Görev ekle',
            description: 'Yeni görev ekler. Koleksiyon verilmezse Genel kullanılır. targetCount verilirse görev sayaçlı olur (ör. 3 bardak su).',
            inputSchema: {
                title: z.string().trim().min(1).describe('Görev başlığı'),
                description: z.string().optional().describe('Görev açıklaması (markdown destekler)'),
                collection: z.string().optional().describe('Koleksiyon adı veya id'),
                date: z.union([z.literal('today'), dateKeySchema]).optional().describe('Görevin günü: "today" veya YYYY-MM-DD'),
                repeat: repeatSchema.optional().describe('daily: her gün, weekdays: hafta içi, weekly: repeatDays günlerinde'),
                repeatDays: repeatDaysSchema.optional().describe('repeat=weekly için günler (0=Pazar ... 6=Cumartesi)'),
                targetCount: z.number().int().min(1).optional().describe('Sayaçlı görev için hedef adet'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ title, description, collection, date, repeat, repeatDays, targetCount }) =>
            runTool(async () => createTask(userId, {
                title,
                description: description ?? '',
                collectionId: await resolveCollectionId(userId, collection),
                date: repeat ? null : resolveDateKey(date) ?? null,
                repeat: repeat ?? null,
                repeatDays: repeatDays ?? [],
                targetCount: targetCount ?? null,
            })),
    );

    server.registerTool(
        'update_task',
        {
            title: 'Görevi düzenle',
            description: 'Bir görevin başlığını, açıklamasını, koleksiyonunu, gününü, tekrarını, sayaç hedefini veya pano durumunu değiştirir. Sadece verilen alanlar değişir. date=null tarihi, repeat=null tekrarı, targetCount=null sayacı kaldırır.',
            inputSchema: {
                taskId: taskIdSchema,
                title: z.string().trim().min(1).optional(),
                description: z.string().optional(),
                collection: z.string().optional().describe('Yeni koleksiyon adı veya id'),
                date: z.union([z.literal('today'), dateKeySchema]).nullable().optional(),
                repeat: repeatSchema.nullable().optional(),
                repeatDays: repeatDaysSchema.optional(),
                targetCount: z.number().int().min(1).nullable().optional().describe('Sayaç hedefi; değişince kalan sayı hedefe sıfırlanır'),
                status: z.string().optional().describe('Pano sütunu kimliği (list_collections içindeki columns.id), ör. todo, inprogress, done'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ taskId, title, description, collection, date, repeat, repeatDays, targetCount, status }) =>
            runTool(async () => updateTask(userId, taskId, {
                title,
                description,
                collectionId: collection ? await resolveCollectionId(userId, collection) : undefined,
                date: date === undefined ? undefined : date === null ? null : resolveDateKey(date),
                repeat,
                repeatDays,
                targetCount,
                status,
            })),
    );

    server.registerTool(
        'set_task_done',
        {
            title: 'Görevi tamamla / geri al',
            description: 'Görevi tamamlandı olarak işaretler (done=true) veya tamamlanmayı geri alır (done=false).',
            inputSchema: { taskId: taskIdSchema, done: z.boolean() },
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
        },
        ({ taskId, done }) => runTool(() => setTaskDone(userId, taskId, done)),
    );

    server.registerTool(
        'change_task_count',
        {
            title: 'Sayacı değiştir',
            description: 'Sayaçlı bir görevin KALAN sayısını değiştirir; uygulamadaki − ve + düğmeleriyle aynıdır. change=-1 bir adım yapıldı demektir (kalan 1 azalır), "kalanı 5 artır" change=5 demektir. Kalan 0 ile hedef adet arasında tutulur; sınıra takılırsa sonuçtaki note alanını kullanıcıya aynen ilet. Kalan 0 olunca görev tamamlanır. Kullanıcının ilerlemeyi mi kalanı mı kastettiği belirsizse sor.',
            inputSchema: {
                taskId: taskIdSchema,
                change: z.number().int().refine((value) => value !== 0, 'change 0 olamaz').describe('Kalan sayıya eklenecek değer, ör. -1 veya 1'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ taskId, change }) => runTool(() => changeRemainingCount(userId, taskId, change)),
    );

    server.registerTool(
        'delete_task',
        {
            title: 'Görevi sil',
            description: 'Görevi kalıcı olarak siler. Geri alınamaz; kullanıcının hangi görevi kastettiğinden emin ol.',
            inputSchema: { taskId: taskIdSchema },
            annotations: { readOnlyHint: false, destructiveHint: true },
        },
        ({ taskId }) => runTool(() => deleteTask(userId, taskId)),
    );

    server.registerTool(
        'archive_tasks',
        {
            title: 'Görevleri arşivle',
            description: 'Görevleri arşivler (uygulamadaki arşivle düğmesi); arşivlenen görevler listelerde görünmez ama silinmez. Ör. tamamlananları arşivlemek için önce list_tasks includeDone=true ile isDone olanları bul.',
            inputSchema: { taskIds: z.array(z.string().min(1)).min(1).describe('Arşivlenecek görev id listesi') },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ taskIds }) => runTool(() => archiveTasks(userId, taskIds)),
    );

    server.registerTool(
        'create_collection',
        {
            title: 'Koleksiyon oluştur',
            description: 'Yeni bir koleksiyon oluşturur.',
            inputSchema: { name: z.string().trim().min(1).max(60) },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ name }) => runTool(() => createCollection(userId, name)),
    );

    server.registerTool(
        'update_collection',
        {
            title: 'Koleksiyonu düzenle',
            description: 'Koleksiyonun adını değiştirir veya Ajanda\'da gizler/gösterir.',
            inputSchema: {
                collection: z.string().describe('Mevcut koleksiyon adı veya id'),
                name: z.string().trim().min(1).max(60).optional().describe('Yeni ad'),
                hiddenFromAgenda: z.boolean().optional().describe('true: Ajanda\'da gizle'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ collection, name, hiddenFromAgenda }) =>
            runTool(async () => updateCollection(userId, await resolveCollectionId(userId, collection), { name, hiddenFromAgenda })),
    );

    server.registerTool(
        'delete_collection',
        {
            title: 'Koleksiyonu sil',
            description: 'Koleksiyonu İÇİNDEKİ TÜM GÖREVLERLE BİRLİKTE kalıcı olarak siler. Geri alınamaz; çalıştırmadan önce kullanıcıya kaç görevin silineceğini söyleyip açıkça onay al.',
            inputSchema: { collection: z.string().describe('Koleksiyon adı veya id') },
            annotations: { readOnlyHint: false, destructiveHint: true },
        },
        ({ collection }) => runTool(async () => deleteCollection(userId, await resolveCollectionId(userId, collection))),
    );

    return server;
}
