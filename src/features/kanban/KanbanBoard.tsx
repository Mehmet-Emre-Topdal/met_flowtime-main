import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { tasksApi } from './api/tasksApi';
import { Button } from 'primereact/button';
import { ConfirmDialog } from 'primereact/confirmdialog';
import { DONE_STATUS, TaskDto, TaskStatus } from '@/types/task';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Checkbox } from 'primereact/checkbox';
import {
    DndContext,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    useSensor,
    useSensors,
    DragOverlay,
    DragEndEvent,
    DragStartEvent,
    rectIntersection,
} from '@dnd-kit/core';
import {
    SortableContext,
    sortableKeyboardCoordinates,
    verticalListSortingStrategy,
    arrayMove,
} from '@dnd-kit/sortable';
import { restrictToWindowEdges, snapCenterToCursor } from '@dnd-kit/modifiers';
import SortableTaskCard from './components/SortableTaskCard';
import DroppableColumn from './components/DroppableColumn';
import CreateTaskDialog from './components/CreateTaskDialog';
import EditTaskDialog from './components/EditTaskDialog';
import BoardColumnsDialog from './components/BoardColumnsDialog';
import MobileColumnTabs, { MOBILE_TAB_DROP_PREFIX } from './components/MobileColumnTabs';
import { useTaskCRUD } from './hooks/useTaskCRUD';
import { useBoardColumns } from './hooks/useBoardColumns';
import { setSelectedTaskId } from './slices/taskSlice';
import { useCollections } from '@/features/collections/hooks/useCollections';

interface KanbanBoardProps {
    filterDaily: boolean;
}

const KanbanBoard = ({ filterDaily }: KanbanBoardProps) => {
    const { t } = useTranslation();
    const {
        user,
        tasks,
        isLoading,
        selectedTaskId,
        dispatch,
        updateTask,
        isCreating,
        isSavingEdit,
        showCreateDialog, setShowCreateDialog,
        newTask, setNewTask,
        showEditDialog, setShowEditDialog,
        editingTask, setEditingTask,
        handleCreateTask,
        handleEditTask,
        handleSaveEdit,
        handleArchiveTask,
        handleClearColumn,
    } = useTaskCRUD();

    const { selectedCollectionId, taskMatchesCollection, isTodayView } = useCollections();
    const { columns: boardColumns, columnIds, columnIdOfTask } = useBoardColumns();
    const [hideCompleted, setHideCompleted] = useState(false);
    const [showColumnsDialog, setShowColumnsDialog] = useState(false);
    const [activeMobileColumnIndex, setActiveMobileColumnIndex] = useState(0);
    const columnsScrollerRef = useRef<HTMLDivElement>(null);
    const [activeId, setActiveId] = useState<string | null>(null);

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const boardTasks = tasks.filter((t: TaskDto) => taskMatchesCollection(t, selectedCollectionId));

    const filteredTasks = tasks.filter((t: TaskDto) => {
        if (!taskMatchesCollection(t, selectedCollectionId)) return false;
        if (filterDaily && !t.isDaily) return false;
        if (hideCompleted && t.status === DONE_STATUS) return false;
        return true;
    });

    const handleDragStart = (event: DragStartEvent) => {
        setActiveId(event.active.id as string);
    };

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;
        setActiveId(null);
        if (!over) return;

        const taskId = active.id as string;
        const overId = over.id as string;
        const activeTask = tasks.find((t: TaskDto) => t.id === taskId);
        if (!activeTask) return;

        let newStatus: TaskStatus | null = null;
        const droppedOnMobileTab = overId.startsWith(MOBILE_TAB_DROP_PREFIX);
        if (droppedOnMobileTab) {
            newStatus = overId.slice(MOBILE_TAB_DROP_PREFIX.length);
        } else if (columnIds.has(overId)) {
            newStatus = overId;
        } else {
            const overTask = tasks.find((t: TaskDto) => t.id === overId);
            if (overTask) newStatus = columnIdOfTask(overTask);
        }

        if (!newStatus) return;

        const isSameColumn = columnIdOfTask(activeTask) === newStatus;
        const columnTasks = tasks
            .filter((t: TaskDto) => columnIdOfTask(t) === newStatus && !t.isArchived)
            .sort((a: TaskDto, b: TaskDto) => a.order - b.order);

        if (isSameColumn) {
            if (taskId === overId) return;

            const oldIndex = columnTasks.findIndex(t => t.id === taskId);
            const newIndex = columnTasks.findIndex(t => t.id === overId);

            if (oldIndex !== -1 && newIndex !== -1) {
                const movedTasks = arrayMove(columnTasks, oldIndex, newIndex);

                // Calculate new order for the moved task
                let newOrder: number;
                if (newIndex === 0) {
                    newOrder = movedTasks[1].order - 1;
                } else if (newIndex === movedTasks.length - 1) {
                    newOrder = movedTasks[movedTasks.length - 2].order + 1;
                } else {
                    newOrder = (movedTasks[newIndex - 1].order + movedTasks[newIndex + 1].order) / 2;
                }

                if (user?.uid) {
                    const patchResult = dispatch(
                        tasksApi.util.updateQueryData("getTasks", user.uid, (draft: TaskDto[]) => {
                            const task = draft.find(t => t.id === taskId);
                            if (task) {
                                task.order = newOrder;
                                draft.sort((a, b) => a.order - b.order);
                            }
                        })
                    );

                    try {
                        await updateTask({
                            taskId,
                            updates: {
                                ...editingTask, // Use spread if available, but let's be explicit
                                title: activeTask.title,
                                description: activeTask.description,
                                isDaily: activeTask.isDaily,
                                order: newOrder
                            } as any
                        }).unwrap();
                    } catch (e) {
                        patchResult.undo();
                        console.error("Failed to reorder task:", e);
                    }
                }
            }
        } else {
            // Moving to a different column
            const overIndex = columnIds.has(overId) || droppedOnMobileTab
                ? columnTasks.length
                : columnTasks.findIndex((t: TaskDto) => t.id === overId);

            let newOrder: number;
            if (columnTasks.length === 0) {
                newOrder = 0;
            } else if (overIndex === -1 || overIndex >= columnTasks.length) {
                newOrder = columnTasks[columnTasks.length - 1].order + 1;
            } else if (overIndex === 0) {
                newOrder = columnTasks[0].order - 1;
            } else {
                newOrder = (columnTasks[overIndex - 1].order + columnTasks[overIndex].order) / 2;
            }

            if (user?.uid) {
                const patchResult = dispatch(
                    tasksApi.util.updateQueryData("getTasks", user.uid, (draft: TaskDto[]) => {
                        const task = draft.find(t => t.id === taskId);
                        if (task) {
                            task.status = newStatus;
                            task.order = newOrder;
                            draft.sort((a, b) => a.order - b.order);
                        }
                    })
                );

                try {
                    await updateTask({
                        taskId,
                        updates: {
                            title: activeTask.title,
                            description: activeTask.description,
                            isDaily: activeTask.isDaily,
                            status: newStatus,
                            order: newOrder
                        } as any
                    }).unwrap();
                } catch (e) {
                    patchResult.undo();
                    console.error("Failed to move task to new column:", e);
                }
            }
        }
    };

    const columns = hideCompleted
        ? boardColumns.filter((column) => column.id !== DONE_STATUS)
        : boardColumns;

    const scrollToMobileColumn = (index: number) => {
        const scroller = columnsScrollerRef.current;
        setActiveMobileColumnIndex(index);
        if (!scroller) return;
        scroller.scrollTo({ left: index * scroller.clientWidth, behavior: 'smooth' });
    };

    const handleColumnsScroll = () => {
        const scroller = columnsScrollerRef.current;
        if (!scroller || scroller.clientWidth === 0) return;
        const visibleIndex = Math.round(scroller.scrollLeft / scroller.clientWidth);
        if (visibleIndex !== activeMobileColumnIndex) setActiveMobileColumnIndex(visibleIndex);
    };

    if (isLoading) {
        return (
            <div className="text-[#6b6b75] text-sm text-center mt-10 animate-pulse">
                {t("tasks.loadingTasks")}
            </div>
        );
    }

    const activeTask = activeId ? filteredTasks.find((t) => t.id === activeId) : null;

    return (
        <div className="flex flex-col gap-6 w-full overflow-hidden">
            <ConfirmDialog />

            <header className="flex justify-end sm:justify-between items-center p-4 sm:p-5 rounded-xl border border-[#ededf2] bg-[#ffffff] gap-2">
                <div className="hidden sm:flex flex-col gap-0.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-[#1d1d22] truncate">{t("tasks.boardView")}</h3>
                </div>
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                        <Checkbox
                            inputId="hide-completed-kanban"
                            checked={hideCompleted}
                            onChange={(e) => setHideCompleted(e.checked ?? false)}
                            className="w-4 h-4 border-[#e2e2ea] rounded-sm"
                        />
                        <label htmlFor="hide-completed-kanban" className="hidden sm:block text-xs text-[#9494a0] cursor-pointer hover:text-[#1d1d22] transition-colors select-none">
                            {t("tasks.hideDoneTasks")}
                        </label>
                    </div>
                    {!isTodayView && (
                        <Button
                            label={t("board.editColumns")}
                            icon="pi pi-sliders-h"
                            onClick={() => setShowColumnsDialog(true)}
                            className="secondary-soft-button p-button-sm px-3 py-2 text-xs"
                            pt={{ label: { className: 'hidden sm:inline' } }}
                        />
                    )}
                    <Button
                        label={t("tasks.newTask")}
                        icon="pi pi-plus"
                        onClick={() => setShowCreateDialog(true)}
                        className="btn-primary p-button-sm px-3 sm:px-4 py-2 text-xs"
                    />
                </div>
            </header>

            {isTodayView && boardTasks.length === 0 && (
                <div className="flex items-center gap-3 flex-wrap px-4 py-3 rounded-xl border border-[#f0e2c8] bg-[#fdf8ef] text-[13px] text-[#8a5a19]">
                    <i className="pi pi-sun text-sm" />
                    <span className="flex-1 min-w-[200px]">{t("board.todayEmpty")}</span>
                    <Link href="/plan" className="px-3 py-1.5 rounded-lg border border-[#e3c793] bg-[#ffffff] font-semibold text-[#8a5a19] no-underline hover:bg-[#fbf1de]">
                        {t("board.openPlan")}
                    </Link>
                </div>
            )}

            <DndContext
                sensors={sensors}
                collisionDetection={rectIntersection}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                modifiers={[restrictToWindowEdges, snapCenterToCursor]}
            >
                <MobileColumnTabs
                    tabs={columns.map((column) => ({
                        id: column.id,
                        label: column.label,
                        color: column.color,
                        count: filteredTasks.filter((t: TaskDto) => columnIdOfTask(t) === column.id).length,
                    }))}
                    activeIndex={Math.min(activeMobileColumnIndex, columns.length - 1)}
                    onSelect={scrollToMobileColumn}
                />
                <div
                    ref={columnsScrollerRef}
                    onScroll={handleColumnsScroll}
                    className="kanban-columns"
                    style={{ '--kanban-column-count': columns.length } as React.CSSProperties}
                >
                    {columns.map((col) => {
                        const colTasks = filteredTasks.filter((t: TaskDto) => columnIdOfTask(t) === col.id);
                        return (
                            <DroppableColumn
                                key={col.id}
                                status={col.id}
                                label={col.label}
                                color={col.color}
                                count={colTasks.length}
                                clearLabel={t("board.clearColumn")}
                                onClear={() => handleClearColumn(col.label, colTasks)}
                            >
                                <SortableContext
                                    id={col.id}
                                    items={colTasks.map((t: TaskDto) => t.id)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    <AnimatePresence mode="popLayout" initial={false}>
                                        {colTasks.map((task) => (
                                            <motion.div
                                                key={task.id}
                                                layout="position"
                                                initial={{ opacity: 0, scale: 0.98 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                exit={{ opacity: 0, scale: 0.98 }}
                                                transition={{
                                                    opacity: { duration: 0.2 },
                                                    layout: { duration: 0.2, ease: "easeInOut" }
                                                }}
                                            >
                                                <SortableTaskCard
                                                    task={task}
                                                    isSelected={selectedTaskId === task.id}
                                                    onClick={() =>
                                                        dispatch(
                                                            setSelectedTaskId(
                                                                task.id === selectedTaskId ? null : task.id
                                                            )
                                                        )
                                                    }
                                                    onEdit={() => handleEditTask(task)}
                                                    onArchive={() => handleArchiveTask(task)}
                                                />
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </SortableContext>
                            </DroppableColumn>
                        );
                    })}
                </div>

                <DragOverlay dropAnimation={null}>
                    {activeTask ? (
                        <div className="p-3.5 rounded-xl border border-[#7c6cd4] bg-[#ffffff] shadow-[0_12px_28px_rgba(20,20,40,0.16)] rotate-1 pointer-events-none w-[250px]">
                            <h5 className="text-[#1d1d22] text-sm leading-tight font-medium">
                                {activeTask.title}
                            </h5>
                        </div>
                    ) : null}
                </DragOverlay>
            </DndContext>

            {showColumnsDialog && (
                <BoardColumnsDialog
                    visible={showColumnsDialog}
                    onHide={() => setShowColumnsDialog(false)}
                    boardTasks={boardTasks}
                    columnIdOfTask={columnIdOfTask}
                />
            )}

            <CreateTaskDialog
                visible={showCreateDialog}
                onHide={() => setShowCreateDialog(false)}
                newTask={newTask}
                setNewTask={setNewTask}
                onCreateTask={handleCreateTask}
                submitting={isCreating}
            />

            <EditTaskDialog
                visible={showEditDialog}
                onHide={() => { setShowEditDialog(false); setEditingTask(null); }}
                editingTask={editingTask}
                setEditingTask={setEditingTask}
                onSaveEdit={handleSaveEdit}
                submitting={isSavingEdit}
            />
        </div >
    );
};

export default KanbanBoard;
