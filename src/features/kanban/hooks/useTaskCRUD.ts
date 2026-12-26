import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { confirmDialog } from 'primereact/confirmdialog';
import {
    useGetTasksQuery,
    useCreateTaskMutation,
    useUpdateTaskMutation,
    useUpdateTaskStatusMutation,
    useArchiveTaskMutation,
    useArchiveTasksMutation,
} from '../api/tasksApi';
import { useAppSelector, useAppDispatch } from '@/hooks/storeHooks';
import { setSelectedTaskId } from '../slices/taskSlice';
import { TODAY_VIEW_ID } from '@/features/collections/slices/collectionSlice';
import { useCollections } from '@/features/collections/hooks/useCollections';
import { todayStr } from '@/utils/dateHelpers';
import { TaskDto, TaskRepeat } from '@/types/task';

export interface EditingTask {
    id: string | null;
    title: string;
    description: string;
    repeat: TaskRepeat | null;
    repeatDays: number[];
    resetWeekly: boolean;
    isNumeric: boolean;
    targetCount: number | null;
    remainingCount: number | null;
    collectionId: string | null;
    totalFocusedTime: number;
    date: string | null;
}

export function useTaskCRUD() {
    const { t } = useTranslation();
    const dispatch = useAppDispatch();
    const { user } = useAppSelector((state) => state.auth);
    const { selectedTaskId } = useAppSelector((state) => state.task);
    const selectedCollectionId = useAppSelector((state) => state.collection.selectedCollectionId);
    const { defaultCollectionId } = useCollections();

    const { data: tasks = [], isLoading } = useGetTasksQuery(user?.uid || '', { skip: !user?.uid });
    const [createTask, { isLoading: isCreating }] = useCreateTaskMutation();
    const [updateTask, { isLoading: isSavingEdit }] = useUpdateTaskMutation();
    const [updateTaskStatus] = useUpdateTaskStatusMutation();
    const [archiveTask] = useArchiveTaskMutation();
    const [archiveTasks] = useArchiveTasksMutation();

    const [showEditDialog, setShowEditDialog] = useState(false);
    const [editingTask, setEditingTask] = useState<EditingTask | null>(null);

    const openCreateDialog = () => {
        const isTodayView = selectedCollectionId === TODAY_VIEW_ID;
        setEditingTask({
            id: null,
            title: '',
            description: '',
            repeat: null,
            repeatDays: [],
            resetWeekly: false,
            isNumeric: false,
            targetCount: null,
            remainingCount: null,
            collectionId: isTodayView ? defaultCollectionId : selectedCollectionId,
            totalFocusedTime: 0,
            date: isTodayView ? todayStr() : null,
        });
        setShowEditDialog(true);
    };

    const handleEditTask = (task: TaskDto) => {
        setEditingTask({
            id: task.id,
            title: task.title,
            description: task.description,
            repeat: task.repeat,
            repeatDays: task.repeatDays,
            resetWeekly: task.resetWeekly,
            isNumeric: task.isNumeric,
            targetCount: task.targetCount,
            remainingCount: task.remainingCount,
            collectionId: task.collectionId,
            totalFocusedTime: task.totalFocusedTime,
            date: task.date,
        });
        setShowEditDialog(true);
    };

    const handleSaveEdit = async () => {
        if (!editingTask || !editingTask.title.trim() || !user?.uid) return;
        try {
            const isNumeric = editingTask.isNumeric;
            const targetCount = isNumeric ? (editingTask.targetCount ?? 0) : null;
            if (editingTask.id === null) {
                await createTask({
                    userId: user.uid,
                    task: {
                        title: editingTask.title.trim(),
                        description: editingTask.description,
                        status: 'todo',
                        repeat: editingTask.repeat,
                        repeatDays: editingTask.repeatDays,
                        resetWeekly: editingTask.resetWeekly,
                        isNumeric,
                        targetCount,
                        collectionId: editingTask.collectionId,
                        date: editingTask.date,
                    },
                    order: tasks.length,
                }).unwrap();
            } else {
                const remainingCount = isNumeric ? (editingTask.remainingCount ?? targetCount) : null;
                await updateTask({
                    taskId: editingTask.id,
                    updates: {
                        title: editingTask.title,
                        description: editingTask.description,
                        repeat: editingTask.repeat,
                        repeatDays: editingTask.repeatDays,
                        resetWeekly: editingTask.resetWeekly,
                        date: editingTask.date,
                        isNumeric,
                        targetCount,
                        remainingCount,
                        collectionId: editingTask.collectionId,
                    },
                }).unwrap();
            }
            setShowEditDialog(false);
            setEditingTask(null);
        } catch (e) {
            console.error(e);
        }
    };

    const handleArchiveTask = (task: TaskDto) => {
        confirmDialog({
            message: `"${task.title}" ${t("tasks.archiveConfirm")}`,
            header: t("tasks.archiveHeader"),
            icon: 'pi pi-exclamation-triangle',
            acceptClassName: 'confirm-danger-button px-4 py-2 rounded-lg ml-2',
            rejectClassName: 'border border-[#ededf2] text-[#9494a0] px-4 py-2 rounded-lg',
            acceptLabel: t("common.delete"),
            rejectLabel: t("common.cancel"),
            accept: async () => {
                try {
                    await archiveTask({ taskId: task.id }).unwrap();
                    if (selectedTaskId === task.id) {
                        dispatch(setSelectedTaskId(null));
                    }
                } catch (e) {
                    console.error(e);
                }
            },
        });
    };

    const handleClearColumn = (columnLabel: string, columnTasks: TaskDto[]) => {
        if (columnTasks.length === 0) return;
        confirmDialog({
            message: t("board.clearColumnConfirm", { column: columnLabel, count: columnTasks.length }),
            header: t("board.clearColumnHeader"),
            icon: 'pi pi-exclamation-triangle',
            acceptClassName: 'confirm-danger-button px-4 py-2 rounded-lg ml-2',
            rejectClassName: 'border border-[#ededf2] text-[#9494a0] px-4 py-2 rounded-lg',
            acceptLabel: t("board.clearColumnAccept"),
            rejectLabel: t("common.cancel"),
            accept: async () => {
                const taskIds = columnTasks.map((task) => task.id);
                try {
                    await archiveTasks({ taskIds }).unwrap();
                    if (selectedTaskId && taskIds.includes(selectedTaskId)) {
                        dispatch(setSelectedTaskId(null));
                    }
                } catch (e) {
                    console.error(e);
                }
            },
        });
    };

    return {
        handleClearColumn,
        user,
        tasks,
        isLoading,
        selectedTaskId,
        dispatch,
        updateTask,
        updateTaskStatus,
        isSavingEdit: isSavingEdit || isCreating,
        openCreateDialog,
        showEditDialog, setShowEditDialog,
        editingTask, setEditingTask,
        handleEditTask,
        handleSaveEdit,
        handleArchiveTask,
    };
}
