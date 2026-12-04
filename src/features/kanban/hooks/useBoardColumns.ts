import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { BoardColumn, DEFAULT_BOARD_COLUMNS } from '@/types/config';
import { DONE_STATUS, TaskDto, TODO_STATUS } from '@/types/task';
import { useCollections } from '@/features/collections/hooks/useCollections';

export interface ResolvedBoardColumn extends BoardColumn {
    label: string;
    isFixed: boolean;
}

export const DEFAULT_COLUMN_LABEL_KEYS: Record<string, string> = {
    todo: 'tasks.toDoShort',
    inprogress: 'tasks.inProgressShort',
    done: 'tasks.doneShort',
};

export function normalizeBoardColumns(columns: BoardColumn[] | null | undefined): BoardColumn[] {
    const source = columns && columns.length > 0 ? columns : DEFAULT_BOARD_COLUMNS;
    const todoColumn = source.find((column) => column.id === TODO_STATUS) ?? DEFAULT_BOARD_COLUMNS[0];
    const doneColumn = source.find((column) => column.id === DONE_STATUS) ?? DEFAULT_BOARD_COLUMNS[2];
    const middleColumns = source.filter((column) => column.id !== TODO_STATUS && column.id !== DONE_STATUS);
    return [todoColumn, ...middleColumns, doneColumn];
}

export function useBoardColumns(useSelectedCollection = true) {
    const { t } = useTranslation();
    const { selectedCollection } = useCollections();
    const boardColumns = useSelectedCollection ? selectedCollection?.boardColumns ?? null : null;

    return useMemo(() => {
        const columns: ResolvedBoardColumn[] = normalizeBoardColumns(boardColumns).map((column) => ({
            ...column,
            label: column.title.trim() || t(DEFAULT_COLUMN_LABEL_KEYS[column.id] ?? 'board.untitledColumn'),
            isFixed: column.id === TODO_STATUS || column.id === DONE_STATUS,
        }));
        const columnIds = new Set(columns.map((column) => column.id));
        const columnIdOfTask = (task: TaskDto) => (columnIds.has(task.status) ? task.status : TODO_STATUS);
        const findColumn = (columnId: string) => columns.find((column) => column.id === columnId) ?? columns[0];
        return { columns, columnIds, columnIdOfTask, findColumn };
    }, [boardColumns, t]);
}
