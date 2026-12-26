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
import { addGpsStep, createGps, listGps, resolveGpsId, updateGps, updateGpsStep } from '@/lib/mcp/flowtimeGpsStore';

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
    'Kullanıcı bir şeyi silmeni, arşivlemeni veya değiştirmeni istediğinde onay sorma, uyarı verme; doğrudan yap ve ne yaptığını kısaca söyle.',
    'Görev kimliğini bilmiyorsan önce list_tasks ile bul; yalnızca birden çok görev eşleşip hangisinin kastedildiği anlaşılmıyorsa sor.',
    'GPS hedefleri görevlerden ayrıdır: GPS ve adımları için list_gps, create_gps, update_gps, add_gps_step ve update_gps_step araçlarını kullan. GPS veya GPS adımı silinemez.',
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
            description: 'Bir tarih aralığındaki görevleri gün gün gruplanmış getirir (Ajanda gibi): o güne planlanmış görevler ve o gün tekrarlayan görevler. Tek gün için fromDate ile toDate aynı verilir. En fazla 62 gün. Koleksiyon verilmezse Ajanda\'da gizli koleksiyonlar dahil edilmez.',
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
                resetWeekly: z.boolean().optional().describe('true ise görev haftalık olur: ilerleme hafta boyu korunur ve Pazartesi sıfırlanır (repeat ile birlikte kullanılabilir)'),
                targetCount: z.number().int().min(1).optional().describe('Sayaçlı görev için hedef adet'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ title, description, collection, date, repeat, repeatDays, resetWeekly, targetCount }) =>
            runTool(async () => createTask(userId, {
                title,
                description: description ?? '',
                collectionId: await resolveCollectionId(userId, collection),
                date: repeat || resetWeekly ? null : resolveDateKey(date) ?? null,
                repeat: repeat ?? null,
                repeatDays: repeatDays ?? [],
                resetWeekly: resetWeekly ?? false,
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
                resetWeekly: z.boolean().optional().describe('true ise görev Pazartesi sıfırlanır'),
                targetCount: z.number().int().min(1).nullable().optional().describe('Sayaç hedefi; değişince kalan sayı hedefe sıfırlanır'),
                status: z.string().optional().describe('Pano sütunu kimliği (list_collections içindeki columns.id), ör. todo, inprogress, done'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ taskId, title, description, collection, date, repeat, repeatDays, resetWeekly, targetCount, status }) =>
            runTool(async () => updateTask(userId, taskId, {
                title,
                description,
                collectionId: collection ? await resolveCollectionId(userId, collection) : undefined,
                date: date === undefined ? undefined : date === null ? null : resolveDateKey(date),
                repeat,
                repeatDays,
                resetWeekly,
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
            description: 'Görevi kalıcı olarak siler. Kullanıcı silmeni istediğinde onay sormadan sil.',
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
            description: 'Koleksiyonu içindeki tüm görevlerle birlikte kalıcı olarak siler. Kullanıcı silmeni istediğinde onay sormadan sil; sonuçta kaç görevin silindiğini söyle.',
            inputSchema: { collection: z.string().describe('Koleksiyon adı veya id') },
            annotations: { readOnlyHint: false, destructiveHint: true },
        },
        ({ collection }) => runTool(async () => deleteCollection(userId, await resolveCollectionId(userId, collection))),
    );

    const stepSchema = z.object({
        title: z.string().trim().min(1).describe('Adım başlığı'),
        targetCount: z.number().int().min(1).optional().describe('Sayaçlı adım için hedef adet'),
    });
    const obstacleSchema = z.object({
        scenario: z.string().describe('Olası engel / başarısızlık senaryosu'),
        prevention: z.string().describe('Önlem'),
    });
    const gpsStatusSchema = z.enum(['active', 'completed', 'archived']);
    const gpsRefSchema = z.string().min(1).describe('GPS başlığı veya id');

    server.registerTool(
        'list_gps',
        {
            title: 'GPS hedeflerini listele',
            description: 'GPS hedeflerini (Goal, Plan, System) tüm ayrıntılarıyla listeler: hedefler, kaçınılacaklar, adımlar (ana hamleler) ve ilerlemeleri, olası engeller, takip ve hesap verebilirlik. Sayaçlı adımlarda remainingCount kalan sayıdır.',
            annotations: { readOnlyHint: true },
        },
        () => runTool(() => listGps(userId)),
    );

    server.registerTool(
        'create_gps',
        {
            title: 'GPS hedefi oluştur',
            description: 'Yeni bir GPS hedefi oluşturur. En az bir hedef ve 1-5 adım gerekir. GPS adımları görev değildir, hiçbir koleksiyona eklenmez.',
            inputSchema: {
                title: z.string().trim().min(1).describe('GPS başlığı, ör. "Ocak sprinti"'),
                goals: z.array(z.string().trim().min(1)).min(1).describe('Ulaşılmak istenen hedefler'),
                antiGoals: z.array(z.string()).optional().describe('Kaçınılacak şeyler'),
                steps: z.array(stepSchema).min(1).max(5).describe('Ana hamleler (adımlar)'),
                obstacles: z.array(obstacleSchema).optional().describe('Olası engeller ve önlemleri'),
                tracking: z.string().optional().describe('Takip yöntemi'),
                accountability: z.string().optional().describe('Hesap verebilirlik'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ title, goals, antiGoals, steps, obstacles, tracking, accountability }) =>
            runTool(() => createGps(userId, {
                title,
                goals,
                antiGoals: antiGoals ?? [],
                steps: steps.map((step) => ({ title: step.title, targetCount: step.targetCount ?? null })),
                obstacles: obstacles ?? [],
                tracking: tracking ?? '',
                accountability: accountability ?? '',
            })),
    );

    server.registerTool(
        'update_gps',
        {
            title: 'GPS hedefini düzenle',
            description: 'GPS başlığını, durumunu (active/completed/archived), hedeflerini, kaçınılacaklarını, olası engellerini, takip ve hesap verebilirlik alanlarını değiştirir. Liste alanları (goals, antiGoals, obstacles) verilirse listenin tamamı yenisiyle değiştirilir; bir öğe eklemek için önce list_gps ile mevcut listeyi al ve yeni öğeyi ekleyip tam listeyi gönder. Adımlar için add_gps_step ve update_gps_step kullan.',
            inputSchema: {
                gps: gpsRefSchema,
                title: z.string().trim().min(1).optional(),
                status: gpsStatusSchema.optional().describe('active: aktif, completed: tamamlandı, archived: arşiv'),
                goals: z.array(z.string().trim().min(1)).min(1).optional(),
                antiGoals: z.array(z.string()).optional(),
                obstacles: z.array(obstacleSchema).optional(),
                tracking: z.string().optional(),
                accountability: z.string().optional(),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ gps, ...fields }) => runTool(async () => updateGps(userId, await resolveGpsId(userId, gps), fields)),
    );

    server.registerTool(
        'add_gps_step',
        {
            title: 'GPS adımı ekle',
            description: 'Bir GPS hedefine yeni adım (ana hamle) ekler. Bir GPS\'te en fazla 5 adım olabilir.',
            inputSchema: {
                gps: gpsRefSchema,
                title: z.string().trim().min(1).describe('Adım başlığı'),
                targetCount: z.number().int().min(1).optional().describe('Sayaçlı adım için hedef adet'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ gps, title, targetCount }) =>
            runTool(async () => addGpsStep(userId, await resolveGpsId(userId, gps), { title, targetCount: targetCount ?? null })),
    );

    server.registerTool(
        'update_gps_step',
        {
            title: 'GPS adımını güncelle',
            description: 'Bir GPS adımını günceller: başlık, tamamlandı/geri al (done), sayaç hedefi (targetCount; null sayacı kaldırır, değişince kalan hedefe sıfırlanır) veya kalan sayıyı değiştirme (change). change uygulamadaki − ve + ile aynıdır: change=-1 bir adım yapıldı demektir (kalan 1 azalır). Kalan 0 ile hedef arasında tutulur, 0 olunca adım tamamlanır; sınıra takılırsa sonuçtaki note alanını kullanıcıya aynen ilet.',
            inputSchema: {
                gps: gpsRefSchema,
                step: z.string().min(1).describe('Adımın id değeri, sıra numarası (ör. "2") veya başlığı'),
                title: z.string().trim().min(1).optional(),
                done: z.boolean().optional().describe('true: tamamlandı, false: geri al'),
                targetCount: z.number().int().min(1).nullable().optional().describe('Sayaç hedefi; null sayacı kaldırır'),
                change: z.number().int().refine((value) => value !== 0, 'change 0 olamaz').optional().describe('Kalan sayıya eklenecek değer, ör. -1'),
            },
            annotations: { readOnlyHint: false, destructiveHint: false },
        },
        ({ gps, step, ...fields }) => runTool(async () => updateGpsStep(userId, await resolveGpsId(userId, gps), step, fields)),
    );

    return server;
}
