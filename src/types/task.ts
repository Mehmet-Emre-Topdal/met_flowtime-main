export type TaskStatus = string;

export type TaskRepeat = 'daily' | 'weekdays' | 'weekly';

export const TASK_REPEAT_VALUES: TaskRepeat[] = ['daily', 'weekdays', 'weekly'];

export const normalizeRepeatDays = (value: unknown): number[] =>
    Array.isArray(value)
        ? [...new Set(value.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b)
        : [];

export const TODO_STATUS = "todo";
export const DONE_STATUS = "done";

export interface TaskDto {
    id: string;
    userId: string;
    title: string;
    description: string;
    status: TaskStatus;
    statusBeforeDone: TaskStatus | null;
    totalFocusedTime: number;
    order: number;
    isArchived: boolean;
    isDaily: boolean;
    repeat: TaskRepeat | null;
    repeatDays: number[];
    lastResetDate: string;
    isNumeric: boolean;
    targetCount: number | null;
    remainingCount: number | null;
    gpsId: string | null;
    majorMoveId: string | null;
    collectionId: string | null;
    date: string | null;
    dayOrder: number | null;
    createdAt: string;
    updatedAt: string;
    completedAt: string | null;
}

export interface TaskCreateInput {
    title: string;
    description: string;
    status: TaskStatus;
    isDaily?: boolean;
    repeat?: TaskRepeat | null;
    repeatDays?: number[];
    isNumeric?: boolean;
    targetCount?: number | null;
    gpsId?: string | null;
    majorMoveId?: string | null;
    collectionId?: string | null;
    date?: string | null;
}

export interface TaskUpdateInput {
    title: string;
    description: string;
    isDaily?: boolean;
    repeat?: TaskRepeat | null;
    repeatDays?: number[];
    isNumeric?: boolean;
    targetCount?: number | null;
    remainingCount?: number | null;
    collectionId?: string | null;
    date?: string | null;
}

export const TASK_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
