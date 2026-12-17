import type { TFunction } from 'i18next';
import { DONE_STATUS, TaskDto } from '@/types/task';

export const WEEK_DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 0];

export const isTaskDone = (task: TaskDto) =>
    task.status === DONE_STATUS || (task.isNumeric && task.remainingCount !== null && task.remainingCount <= 0);

const parseDateKeyAsDate = (dateKey: string) => {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
};

export const isRepeatingTask = (task: TaskDto) => task.repeat !== null;

export const taskRepeatsOn = (task: TaskDto, dateKey: string) => {
    if (task.repeat === 'daily') return true;
    const weekday = parseDateKeyAsDate(dateKey).getDay();
    if (task.repeat === 'weekdays') return weekday !== 0 && weekday !== 6;
    return task.repeat === 'weekly' && task.repeatDays.includes(weekday);
};

export const repeatLabel = (task: Pick<TaskDto, 'repeat' | 'repeatDays'>, t: TFunction) => {
    if (task.repeat === 'daily') return t('tasks.repeatDaily');
    if (task.repeat === 'weekdays') return t('tasks.repeatWeekdays');
    if (task.repeat === 'weekly') {
        return WEEK_DAY_NUMBERS.filter((day) => task.repeatDays.includes(day))
            .map((day) => t(`tasks.weekdayShort.${day}`))
            .join(', ');
    }
    return '';
};

export const isTaskInToday = (task: TaskDto, todayKey: string) => {
    if (isRepeatingTask(task)) return taskRepeatsOn(task, todayKey);
    return task.date !== null && (task.date === todayKey || (task.date < todayKey && !isTaskDone(task)));
};
