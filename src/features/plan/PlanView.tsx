import React, { useMemo, useRef, useState } from 'react';
import {
    CollisionDetection,
    DndContext,
    DragEndEvent,
    DragOverlay,
    DragStartEvent,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    pointerWithin,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { DONE_STATUS, TODO_STATUS, TaskDto } from '@/types/task';
import { REPEAT_LABEL_KEYS, isRepeatingTask, isTaskDone, taskRepeatsOn } from '@/features/kanban/utils/taskSchedule';
import { ConfirmDialog } from 'primereact/confirmdialog';
import { useTranslation } from 'react-i18next';
import { useTaskCRUD } from '@/features/kanban/hooks/useTaskCRUD';
import { useUpdateTaskDatesMutation } from '@/features/kanban/api/tasksApi';
import EditTaskDialog from '@/features/kanban/components/EditTaskDialog';
import { useCollections } from '@/features/collections/hooks/useCollections';
import { todayStr } from '@/utils/dateHelpers';
import PlanTaskCard, { BEFORE_TASK_DROP_PREFIX } from './components/PlanTaskCard';
import PlanDropZone from './components/PlanDropZone';
import DayTasksDialog from './components/DayTasksDialog';
import {
    FULL_MONTH_NAMES,
    SHORT_DAY_NAMES,
    SHORT_MONTH_NAMES,
    WEEK_HEADS,
    addDays,
    daysFromToday,
    mondayOf,
    monthGridDates,
    parseDateKey,
    relativeDayLabel,
    toDateKey,
    weekRangeLabel,
} from './planDates';

type CalendarView = 'week' | 'month';

const POOL_DROP_ID = 'pool';
const DAY_DROP_PREFIX = 'day:';
const ALL_COLLECTIONS = 'all';
const GPS_COLOR = '#2f9183';
const MONTH_CELL_TASK_LIMIT = 3;

const compareByDayOrder = (a: TaskDto, b: TaskDto) =>
    (a.dayOrder ?? Number.POSITIVE_INFINITY) - (b.dayOrder ?? Number.POSITIVE_INFINITY) || a.order - b.order;

const preferTaskInsertionCollision: CollisionDetection = (args) => {
    const collisions = pointerWithin(args);
    const insertionCollision = collisions.find((collision) => String(collision.id).startsWith(BEFORE_TASK_DROP_PREFIX));
    return insertionCollision ? [insertionCollision] : collisions;
};

const PlanView = () => {
    const {
        tasks,
        isLoading,
        isSavingEdit,
        showEditDialog, setShowEditDialog,
        editingTask, setEditingTask,
        handleEditTask,
        handleSaveEdit,
        handleArchiveTask,
        updateTaskStatus,
    } = useTaskCRUD();
    const { t } = useTranslation();
    const { collections, defaultCollectionId } = useCollections();
    const [updateTaskDates] = useUpdateTaskDatesMutation();

    const todayKey = todayStr();
    const tomorrowKey = toDateKey(addDays(parseDateKey(todayKey), 1));
    const [calendarView, setCalendarView] = useState<CalendarView>('week');
    const [cursorKey, setCursorKey] = useState(todayKey);
    const [poolFilter, setPoolFilter] = useState(ALL_COLLECTIONS);
    const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
    const [openDayKey, setOpenDayKey] = useState<string | null>(null);
    const lastDragEndedAtRef = useRef(0);

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
        useSensor(KeyboardSensor)
    );

    const collectionIdOfTask = (task: TaskDto) => task.collectionId ?? (task.gpsId ? null : defaultCollectionId);
    const collectionInfo = (task: TaskDto) => {
        if (task.gpsId && !task.collectionId) return { name: 'GPS', color: GPS_COLOR };
        const collection = collections.find((item) => item.id === collectionIdOfTask(task));
        return { name: collection?.name ?? '', color: collection?.color ?? '#bcbcc6' };
    };

    const tasksByDate = useMemo(() => {
        const grouped = new Map<string, TaskDto[]>();
        tasks.forEach((task) => {
            if (!task.date || isRepeatingTask(task)) return;
            const list = grouped.get(task.date) ?? [];
            list.push(task);
            grouped.set(task.date, list);
        });
        grouped.forEach((list) => list.sort(compareByDayOrder));
        return grouped;
    }, [tasks]);

    const tasksOn = (dateKey: string) => tasksByDate.get(dateKey) ?? [];
    const matchesPoolFilter = (task: TaskDto) => poolFilter === ALL_COLLECTIONS || collectionIdOfTask(task) === poolFilter;
    const datedTasks = tasks.filter((task) => !isRepeatingTask(task));
    const repeatingTasks = tasks.filter(isRepeatingTask);
    const repeatingTasksOn = (dateKey: string) =>
        dateKey >= todayKey ? repeatingTasks.filter((task) => taskRepeatsOn(task, dateKey)) : [];
    const lateTasks = datedTasks.filter((task) => task.date && task.date < todayKey && !isTaskDone(task) && matchesPoolFilter(task));
    const undatedTasks = datedTasks.filter((task) => !task.date && !isTaskDone(task) && matchesPoolFilter(task));
    const poolRepeatingTasks = repeatingTasks.filter(matchesPoolFilter);
    const carryTasks = datedTasks.filter((task) => task.date && task.date <= todayKey && !isTaskDone(task));

    const cursor = parseDateKey(cursorKey);
    const weekStart = mondayOf(cursor);
    const isWeekView = calendarView === 'week';
    const calendarLabel = isWeekView
        ? weekRangeLabel(weekStart)
        : `${FULL_MONTH_NAMES[cursor.getMonth()]} ${cursor.getFullYear()}`;

    const shiftCalendar = (direction: -1 | 1) => {
        if (isWeekView) {
            setCursorKey(toDateKey(addDays(cursor, direction * 7)));
            return;
        }
        setCursorKey(toDateKey(new Date(cursor.getFullYear(), cursor.getMonth() + direction, 1)));
    };

    const setTaskDate = (taskId: string, date: string | null) => {
        const task = tasks.find((item) => item.id === taskId);
        if (!task || task.date === date) return;
        updateTaskDates({ changes: [{ taskId, date, dayOrder: null }] });
    };

    const placeTaskInDay = (taskId: string, dateKey: string, beforeTaskId: string | null) => {
        const task = tasks.find((item) => item.id === taskId);
        if (!task) return;
        const dayList = tasksOn(dateKey).filter((item) => item.id !== taskId);
        const beforeIndex = beforeTaskId ? dayList.findIndex((item) => item.id === beforeTaskId) : -1;
        dayList.splice(beforeIndex === -1 ? dayList.length : beforeIndex, 0, task);
        const changes = dayList
            .map((item, index) => ({ item, index }))
            .filter(({ item, index }) => item.dayOrder !== index || item.date !== dateKey)
            .map(({ item, index }) => ({ taskId: item.id, date: dateKey, dayOrder: index }));
        if (changes.length > 0) updateTaskDates({ changes });
    };

    const carryAllToTomorrow = () => {
        const changes = carryTasks
            .filter((task) => task.date !== tomorrowKey)
            .map((task) => ({ taskId: task.id, date: tomorrowKey, dayOrder: null }));
        if (changes.length > 0) updateTaskDates({ changes });
    };

    const handleDragStart = (event: DragStartEvent) => setDraggingTaskId(String(event.active.id));

    const openDayFromCalendar = (event: React.MouseEvent, dateKey: string) => {
        if (event.timeStamp - lastDragEndedAtRef.current < 400) return;
        setOpenDayKey(dateKey);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        lastDragEndedAtRef.current = performance.now();
        setDraggingTaskId(null);
        const overId = event.over ? String(event.over.id) : null;
        if (!overId) return;
        const taskId = String(event.active.id);
        if (overId === POOL_DROP_ID) {
            setTaskDate(taskId, null);
            return;
        }
        if (overId.startsWith(DAY_DROP_PREFIX)) {
            placeTaskInDay(taskId, overId.slice(DAY_DROP_PREFIX.length), null);
            return;
        }
        if (overId.startsWith(BEFORE_TASK_DROP_PREFIX)) {
            const beforeTaskId = overId.slice(BEFORE_TASK_DROP_PREFIX.length);
            const beforeTask = tasks.find((item) => item.id === beforeTaskId);
            if (beforeTask?.date && beforeTaskId !== taskId) placeTaskInDay(taskId, beforeTask.date, beforeTaskId);
        }
    };

    const draggingTask = draggingTaskId ? tasks.find((task) => task.id === draggingTaskId) : null;

    const deleteTask = (task: TaskDto) => handleArchiveTask(task);

    const toggleTaskDone = (task: TaskDto) =>
        updateTaskStatus({ taskId: task.id, status: isTaskDone(task) ? TODO_STATUS : DONE_STATUS });

    const isTaskDoneOnDay = (task: TaskDto, dateKey: string) =>
        isRepeatingTask(task) ? dateKey === todayKey && isTaskDone(task) : isTaskDone(task);

    const openWeekOf = (dateKey: string) => {
        setOpenDayKey(null);
        setCursorKey(dateKey);
        setCalendarView('week');
    };

    const deleteEditingTask = () => {
        const task = editingTask ? tasks.find((item) => item.id === editingTask.id) : null;
        if (!task) return;
        setShowEditDialog(false);
        setEditingTask(null);
        handleArchiveTask(task);
    };

    const repeatSubtitle = (task: TaskDto, collectionName: string) =>
        task.repeat ? [t(REPEAT_LABEL_KEYS[task.repeat]), collectionName].filter(Boolean).join(' · ') : collectionName;

    const renderCard = (task: TaskDto, variant: 'pool' | 'late' | 'week' | 'month' | 'repeat', dateKey?: string) => {
        const info = collectionInfo(task);
        const subtitle = variant === 'late' && task.date
            ? `${info.name} · ${relativeDayLabel(task.date, todayKey)}`
            : variant === 'repeat' && task.repeat
                ? t(REPEAT_LABEL_KEYS[task.repeat])
                : isRepeatingTask(task) ? repeatSubtitle(task, info.name) : undefined;
        const isDone = isTaskDoneOnDay(task, dateKey ?? todayKey);
        return (
            <PlanTaskCard
                key={task.id}
                task={task}
                variant={variant}
                collectionName={info.name}
                collectionColor={info.color}
                subtitle={subtitle}
                isDone={isDone}
                onOpen={() => handleEditTask(task)}
                onDelete={() => deleteTask(task)}
                onRemoveDate={variant === 'week' ? () => setTaskDate(task.id, null) : undefined}
                editLabel={t('tasks.editTask')}
                deleteLabel={t('common.delete')}
                removeDateLabel="Tarihi kaldır"
            />
        );
    };

    const segmentClass = (active: boolean) =>
        `px-3.5 py-1.5 text-[13px] rounded-[7px] transition-colors ${active
            ? 'bg-[#ffffff] text-[#4a3ba6] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
            : 'text-[#5d5d68] font-medium'}`;

    const chipClass = (active: boolean) =>
        `inline-flex items-center gap-[5px] px-2.5 py-[5px] rounded-full text-xs font-semibold border transition-colors ${active
            ? 'border-[#7c6cd4] bg-[#7c6cd4]/[0.08] text-[#4a3ba6]'
            : 'border-[#e6e6ec] bg-[#ffffff] text-[#5d5d68]'}`;

    const iconButtonClass = 'w-8 h-8 rounded-[9px] border border-[#e2e2ea] bg-[#ffffff] text-[#46464f] flex items-center justify-center hover:bg-[#f4f4f7]';

    return (
        <div className="flex flex-col w-full pb-10 animate-fade-in">
            <div className="flex items-end justify-between gap-[18px] flex-wrap mb-5">
                <div>
                    <h1 className="text-[25px] font-bold tracking-tight text-[#1d1d22]">Ajanda</h1>
                    <p className="text-sm text-[#6b6b75] mt-[7px] max-w-[64ch]">
                        Görevleri listeden sürükleyip bir güne bırak. Günler arasında taşıyabilir, bir kartın üstüne bırakarak sırasını değiştirebilir, listeye geri bırakarak tarihini kaldırabilirsin.
                    </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="flex items-center gap-1">
                        <button type="button" aria-label="Önceki" onClick={() => shiftCalendar(-1)} className={iconButtonClass}>
                            <i className="pi pi-chevron-left text-xs" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setCursorKey(todayKey)}
                            className="h-8 px-[13px] rounded-[9px] border border-[#e2e2ea] bg-[#ffffff] text-[#1d1d22] text-[13px] font-semibold hover:bg-[#f4f4f7]"
                        >
                            Bugün
                        </button>
                        <button type="button" aria-label="Sonraki" onClick={() => shiftCalendar(1)} className={iconButtonClass}>
                            <i className="pi pi-chevron-right text-xs" />
                        </button>
                    </div>
                    <span className="text-[15px] font-bold text-[#1d1d22] min-w-[190px]">{calendarLabel}</span>
                    <div className="flex gap-1 bg-[#ececf1] p-1 rounded-[9px]">
                        <button type="button" onClick={() => setCalendarView('week')} className={segmentClass(isWeekView)}>Hafta</button>
                        <button type="button" onClick={() => setCalendarView('month')} className={segmentClass(!isWeekView)}>Ay</button>
                    </div>
                </div>
            </div>

            {carryTasks.length > 0 && (
                <div className="flex items-center gap-4 flex-wrap bg-[#fdf8ef] border border-[#f0e2c8] rounded-[14px] px-4 py-3 mb-4">
                    <div className="flex-[1_1_320px] min-w-0">
                        <div className="text-[13.5px] font-bold text-[#8a5a19]">
                            Bugünden ve öncesinden kalan {carryTasks.length} görev var
                        </div>
                        <div className="text-[12.5px] text-[#8f7550] mt-[3px] leading-snug">
                            {carryTasks.slice(0, 3).map((task) => task.title).join(', ')}
                            {carryTasks.length > 3 ? ` ve ${carryTasks.length - 3} görev daha` : ''}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={carryAllToTomorrow}
                        className="px-3.5 py-2 rounded-[9px] border border-[#e3c793] bg-[#ffffff] text-[#8a5a19] text-[13px] font-semibold hover:bg-[#fbf1de]"
                    >
                        Hepsini yarına taşı
                    </button>
                </div>
            )}

            <DndContext
                sensors={sensors}
                collisionDetection={preferTaskInsertionCollision}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragCancel={() => setDraggingTaskId(null)}
            >
                <div className="flex flex-col gap-[18px]">
                    <PlanDropZone
                        id={POOL_DROP_ID}
                        className="w-full bg-[#ffffff] border border-[#ededf2] rounded-2xl p-4 shadow-[0_1px_3px_rgba(20,20,40,0.05)]"
                    >
                        <div className="flex items-center gap-x-4 gap-y-2.5 flex-wrap mb-3">
                            <div className="text-[11px] font-bold tracking-[0.09em] text-[#6b6b75]">TARİHSİZ GÖREVLER</div>
                            <div className="text-xs text-[#7a7a84]">Sürükle ve aşağıdaki takvimde bir güne bırak.</div>
                            <div className="flex gap-[5px] flex-wrap ml-auto">
                                <button type="button" onClick={() => setPoolFilter(ALL_COLLECTIONS)} className={chipClass(poolFilter === ALL_COLLECTIONS)}>
                                    Tümü
                                </button>
                                {collections.map((collection) => (
                                    <button
                                        key={collection.id}
                                        type="button"
                                        onClick={() => setPoolFilter(collection.id)}
                                        className={chipClass(poolFilter === collection.id)}
                                    >
                                        <span className="w-2 h-2 rounded-[3px] shrink-0" style={{ background: collection.color }} />
                                        {collection.name}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {isLoading ? (
                            <div className="text-[12.5px] text-[#7a7a84] py-2.5 text-center animate-pulse">Görevler yükleniyor...</div>
                        ) : (
                            <>
                                {lateTasks.length > 0 && (
                                    <>
                                        <div className="text-[11px] font-bold tracking-[0.06em] text-[#b03f3f] mt-1 mb-[7px] mx-0.5">GECİKENLER</div>
                                        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2 mb-3.5">
                                            {lateTasks.map((task) => renderCard(task, 'late'))}
                                        </div>
                                    </>
                                )}
                                <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2 max-h-[320px] overflow-y-auto">
                                    {undatedTasks.map((task) => renderCard(task, 'pool'))}
                                </div>
                                {poolRepeatingTasks.length > 0 && (
                                    <>
                                        <div className="text-[11px] font-bold tracking-[0.06em] text-[#6a5cc0] mt-3.5 mb-[7px] mx-0.5">TEKRARLAYANLAR</div>
                                        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
                                            {poolRepeatingTasks.map((task) => renderCard(task, 'pool', todayKey))}
                                        </div>
                                    </>
                                )}
                                {lateTasks.length + undatedTasks.length + poolRepeatingTasks.length === 0 && (
                                    <div className="text-[12.5px] text-[#7a7a84] py-2.5 px-1 text-center leading-normal">
                                        Tarihsiz görev kalmadı. Bir görevin tarihini kaldırmak için buraya sürükle.
                                    </div>
                                )}
                            </>
                        )}
                    </PlanDropZone>

                    <div className="min-w-0 overflow-x-auto pb-1">
                        {isWeekView ? (
                            <div className="grid grid-cols-7 gap-2.5 min-w-[880px]">
                                {Array.from({ length: 7 }, (_, index) => {
                                    const day = addDays(weekStart, index);
                                    const dateKey = toDateKey(day);
                                    const diff = daysFromToday(dateKey, todayKey);
                                    const dayTasks = tasksOn(dateKey);
                                    const dayRepeatingTasks = repeatingTasksOn(dateKey);
                                    const isToday = diff === 0;
                                    const isTomorrow = diff === 1;
                                    const tone = isTomorrow
                                        ? 'border-[#7c6cd4]/40 bg-[#7c6cd4]/[0.04]'
                                        : isToday
                                            ? 'border-[#e6dfa8] bg-[#fffdf3]'
                                            : diff < 0
                                                ? 'border-[#ececf2] bg-[#f7f7f9]'
                                                : 'border-[#ececf2] bg-[#fbfbfd]';
                                    return (
                                        <PlanDropZone
                                            key={dateKey}
                                            id={`${DAY_DROP_PREFIX}${dateKey}`}
                                            className={`min-h-[380px] rounded-[13px] px-2 pt-2.5 pb-3 border ${tone}`}
                                        >
                                            <div className="flex items-baseline justify-between gap-1.5 px-1 pt-0.5 pb-2.5">
                                                <span className={`text-[13px] font-bold ${isToday || isTomorrow ? 'text-[#4a3ba6]' : diff < 0 ? 'text-[#8a8a94]' : 'text-[#1d1d22]'}`}>
                                                    {isToday ? 'Bugün' : isTomorrow ? 'Yarın' : SHORT_DAY_NAMES[day.getDay()]}
                                                </span>
                                                <span className={`text-[11.5px] font-semibold ${diff < 0 ? 'text-[#9a9aa4]' : 'text-[#6b6b75]'}`}>
                                                    {day.getDate()} {SHORT_MONTH_NAMES[day.getMonth()]}
                                                </span>
                                            </div>
                                            <div className="flex flex-col gap-[7px]">
                                                {dayRepeatingTasks.map((task) => renderCard(task, 'repeat', dateKey))}
                                                {dayTasks.map((task) => renderCard(task, 'week'))}
                                            </div>
                                            {dayTasks.length + dayRepeatingTasks.length === 0 && (
                                                <div className="border border-dashed border-[#dcdce5] rounded-[10px] py-4 px-1.5 text-center text-[11.5px] text-[#9a9aa4]">
                                                    Buraya bırak
                                                </div>
                                            )}
                                        </PlanDropZone>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="min-w-[820px]">
                                <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                                    {WEEK_HEADS.map((head) => (
                                        <div key={head} className="text-[11px] font-bold tracking-[0.06em] text-[#6b6b75] px-1.5">{head}</div>
                                    ))}
                                </div>
                                <div className="grid grid-cols-7 gap-1.5">
                                    {monthGridDates(cursor).map((day) => {
                                        const dateKey = toDateKey(day);
                                        const diff = daysFromToday(dateKey, todayKey);
                                        const dayTasks = tasksOn(dateKey);
                                        const dayRepeatingCount = repeatingTasksOn(dateKey).length;
                                        const inMonth = day.getMonth() === cursor.getMonth();
                                        return (
                                            <PlanDropZone
                                                key={dateKey}
                                                id={`${DAY_DROP_PREFIX}${dateKey}`}
                                                className={`min-h-[112px] rounded-[10px] p-1.5 border cursor-pointer transition-colors hover:border-[#7c6cd4]/50 ${diff === 1 ? 'border-[#7c6cd4]/40' : 'border-[#ececf2]'} ${inMonth ? (diff < 0 ? 'bg-[#f7f7f9]' : 'bg-[#ffffff]') : 'bg-[#f4f4f7]'}`}
                                                onClick={(event) => openDayFromCalendar(event, dateKey)}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => setOpenDayKey(dateKey)}
                                                    aria-label={`${day.getDate()} ${FULL_MONTH_NAMES[day.getMonth()]} görevlerini gör`}
                                                    className={`text-xs font-bold min-w-6 h-6 px-1.5 rounded-full ${diff === 0
                                                        ? 'bg-[#7c6cd4] text-white'
                                                        : inMonth
                                                            ? diff < 0 ? 'text-[#8a8a94]' : 'text-[#1d1d22]'
                                                            : 'text-[#b3b3bc]'}`}
                                                >
                                                    {day.getDate()}
                                                </button>
                                                <div className="flex flex-col gap-1 mt-1">
                                                    {dayTasks.slice(0, MONTH_CELL_TASK_LIMIT).map((task) => renderCard(task, 'month'))}
                                                </div>
                                                {dayRepeatingCount > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenDayKey(dateKey)}
                                                        className="mt-1 flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[#6a5cc0] hover:bg-[#f0eefa]"
                                                    >
                                                        <i className="pi pi-replay text-[8px]" />
                                                        {dayRepeatingCount} tekrarlayan
                                                    </button>
                                                )}
                                                {dayTasks.length > MONTH_CELL_TASK_LIMIT && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenDayKey(dateKey)}
                                                        className="mt-1 px-1.5 py-0.5 rounded-[5px] text-[11px] font-semibold text-[#5a4bb0] hover:bg-[#f0eefa]"
                                                    >
                                                        +{dayTasks.length - MONTH_CELL_TASK_LIMIT} görev
                                                    </button>
                                                )}
                                            </PlanDropZone>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <DragOverlay dropAnimation={null}>
                    {draggingTask ? (
                        <div className="px-3 py-2 rounded-[10px] border border-[#7c6cd4] bg-[#ffffff] shadow-[0_12px_28px_rgba(20,20,40,0.16)] rotate-1 pointer-events-none max-w-[240px]">
                            <span className="text-[12.5px] font-semibold text-[#1d1d22]">{draggingTask.title}</span>
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>

            <EditTaskDialog
                visible={showEditDialog}
                onHide={() => { setShowEditDialog(false); setEditingTask(null); }}
                editingTask={editingTask}
                setEditingTask={setEditingTask}
                onSaveEdit={handleSaveEdit}
                onDelete={deleteEditingTask}
                submitting={isSavingEdit}
            />
            <DayTasksDialog
                dateKey={openDayKey}
                todayKey={todayKey}
                plannedTasks={openDayKey ? tasksOn(openDayKey) : []}
                repeatingTasks={openDayKey ? repeatingTasksOn(openDayKey) : []}
                collectionInfo={collectionInfo}
                isTaskDoneOnDay={(task) => isTaskDoneOnDay(task, openDayKey ?? todayKey)}
                onHide={() => setOpenDayKey(null)}
                onOpenTask={handleEditTask}
                onDeleteTask={deleteTask}
                onToggleDone={toggleTaskDone}
                onOpenWeek={isWeekView || !openDayKey ? undefined : () => openWeekOf(openDayKey)}
            />
            <ConfirmDialog />
        </div>
    );
};

export default PlanView;
