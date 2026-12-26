import type { TFunction } from 'i18next';
import { DONE_STATUS, TASK_DATE_PATTERN, TaskDto, WEEKLY_RESET_DAY } from '@/types/task';

export const WEEK_DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 0];

const MS_PER_DAY = 86400000;

export const isTaskDone = (task: TaskDto) =>
    task.status === DONE_STATUS || (task.isNumeric && task.remainingCount !== null && task.remainingCount <= 0);

const parseUtcDateKey = (dateKey: string) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
};

const formatUtcDateKey = (utcMs: number) => new Date(utcMs).toISOString().slice(0, 10);

const weekdayOfUtcDateKey = (dateKey: string) => new Date(parseUtcDateKey(dateKey)).getUTCDay();

export const mondayOfDateKey = (dateKey: string): string => {
    const weekday = weekdayOfUtcDateKey(dateKey);
    const daysSinceMonday = (weekday - WEEKLY_RESET_DAY + 7) % 7;
    return formatUtcDateKey(parseUtcDateKey(dateKey) - daysSinceMonday * MS_PER_DAY);
};

export const isRepeatingTask = (task: Pick<TaskDto, 'repeat' | 'resetWeekly'>) =>
    task.repeat !== null || task.resetWeekly;

export const isSameRepeatCycle = (
    task: Pick<TaskDto, 'resetWeekly'>,
    dateKey: string,
    referenceDateKey: string
): boolean => {
    if (task.resetWeekly) {
        return mondayOfDateKey(dateKey) === mondayOfDateKey(referenceDateKey);
    }
    return dateKey === referenceDateKey;
};

export const shouldResetRepeatingTask = (
    task: Pick<TaskDto, 'repeat' | 'repeatDays' | 'resetWeekly' | 'lastResetDate'>,
    todayKey: string
): boolean => {
    if (!task.repeat && !task.resetWeekly) return false;
    if (!TASK_DATE_PATTERN.test(task.lastResetDate)) return true;
    if (task.lastResetDate >= todayKey) return false;
    if (task.resetWeekly) {
        return mondayOfDateKey(todayKey) > mondayOfDateKey(task.lastResetDate);
    }
    if (task.repeat === 'daily') return true;
    const lastMs = parseUtcDateKey(task.lastResetDate);
    const todayMs = parseUtcDateKey(todayKey);
    const dayDiff = Math.round((todayMs - lastMs) / MS_PER_DAY);
    if (dayDiff >= 7) {
        return task.repeat === 'weekdays' || task.repeatDays.length > 0;
    }
    for (let offset = 1; offset <= dayDiff; offset++) {
        const weekday = new Date(lastMs + offset * MS_PER_DAY).getUTCDay();
        if (task.repeat === 'weekdays' && weekday !== 0 && weekday !== 6) return true;
        if (task.repeat === 'weekly' && task.repeatDays.includes(weekday)) return true;
    }
    return false;
};

export const taskRepeatsOn = (task: Pick<TaskDto, 'repeat' | 'repeatDays' | 'resetWeekly'>, dateKey: string) => {
    if (task.repeat === 'daily') return true;
    if (task.repeat === null) return task.resetWeekly;
    const weekday = weekdayOfUtcDateKey(dateKey);
    if (task.repeat === 'weekdays') return weekday !== 0 && weekday !== 6;
    return task.repeat === 'weekly' && task.repeatDays.includes(weekday);
};

export const repeatLabel = (task: Pick<TaskDto, 'repeat' | 'repeatDays' | 'resetWeekly'>, t: TFunction) => {
    const parts: string[] = [];
    if (task.repeat === 'daily') parts.push(t('tasks.repeatDaily'));
    else if (task.repeat === 'weekdays') parts.push(t('tasks.repeatWeekdays'));
    else if (task.repeat === 'weekly') {
        const days = WEEK_DAY_NUMBERS.filter((day) => task.repeatDays.includes(day))
            .map((day) => t(`tasks.weekdayShort.${day}`))
            .join(', ');
        if (days) parts.push(days);
    }
    if (task.resetWeekly) parts.push(t('tasks.resetWeeklyShort'));
    return parts.join(' · ');
};

export const isTaskInToday = (task: TaskDto, todayKey: string) => {
    if (isRepeatingTask(task)) return taskRepeatsOn(task, todayKey);
    return task.date !== null && (task.date === todayKey || (task.date < todayKey && !isTaskDone(task)));
};
