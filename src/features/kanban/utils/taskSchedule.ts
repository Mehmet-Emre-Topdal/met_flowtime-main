import { DONE_STATUS, TaskDto, TaskRepeat } from '@/types/task';

export const isTaskDone = (task: TaskDto) =>
    task.status === DONE_STATUS || (task.isNumeric && task.remainingCount !== null && task.remainingCount <= 0);

const parseDateKeyAsDate = (dateKey: string) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
};

export const isWeekdayKey = (dateKey: string) => {
    const weekday = parseDateKeyAsDate(dateKey).getDay();
    return weekday !== 0 && weekday !== 6;
};

export const isRepeatingTask = (task: TaskDto) => task.repeat !== null;

export const taskRepeatsOn = (task: TaskDto, dateKey: string) =>
    task.repeat === 'daily' || (task.repeat === 'weekdays' && isWeekdayKey(dateKey));

export const REPEAT_LABEL_KEYS: Record<TaskRepeat, string> = {
    daily: 'tasks.repeatDaily',
    weekdays: 'tasks.repeatWeekdays',
};

export const isTaskInToday = (task: TaskDto, todayKey: string) => {
    if (isRepeatingTask(task)) return taskRepeatsOn(task, todayKey);
    return task.date !== null && (task.date === todayKey || (task.date < todayKey && !isTaskDone(task)));
};
