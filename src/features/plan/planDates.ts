import { getDateString } from '@/utils/dateHelpers';

export const SHORT_DAY_NAMES = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
export const SHORT_MONTH_NAMES = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const FULL_MONTH_NAMES = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const FULL_DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const WEEK_HEADS = ['PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT', 'PAZ'];

const MS_PER_DAY = 86400000;

export function parseDateKey(dateKey: string): Date {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
}

export function toDateKey(date: Date): string {
    return getDateString(date);
}

export function addDays(date: Date, amount: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + amount);
    return next;
}

export function mondayOf(date: Date): Date {
    return addDays(date, -((date.getDay() + 6) % 7));
}

export function daysFromToday(dateKey: string, todayKey: string): number {
    return Math.round((parseDateKey(dateKey).getTime() - parseDateKey(todayKey).getTime()) / MS_PER_DAY);
}

export function relativeDayLabel(dateKey: string, todayKey: string): string {
    const diff = daysFromToday(dateKey, todayKey);
    if (diff === 0) return 'Bugün';
    if (diff === 1) return 'Yarın';
    if (diff === -1) return 'Dün';
    if (diff < 0) return `${-diff} gün gecikti`;
    const date = parseDateKey(dateKey);
    return `${date.getDate()} ${SHORT_MONTH_NAMES[date.getMonth()]}`;
}

export function weekRangeLabel(weekStart: Date): string {
    const weekEnd = addDays(weekStart, 6);
    const startMonth = weekStart.getMonth() !== weekEnd.getMonth() ? ` ${FULL_MONTH_NAMES[weekStart.getMonth()]}` : '';
    return `${weekStart.getDate()}${startMonth} – ${weekEnd.getDate()} ${FULL_MONTH_NAMES[weekEnd.getMonth()]} ${weekEnd.getFullYear()}`;
}

export function monthGridDates(cursor: Date): Date[] {
    const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const lastOfMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const gridStart = mondayOf(firstOfMonth);
    const daySpan = Math.round((lastOfMonth.getTime() - gridStart.getTime()) / MS_PER_DAY) + 1;
    const cellCount = Math.ceil(daySpan / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => addDays(gridStart, index));
}

export function fullDayLabel(dateKey: string): string {
    const date = parseDateKey(dateKey);
    return `${date.getDate()} ${FULL_MONTH_NAMES[date.getMonth()]} ${FULL_DAY_NAMES[date.getDay()]}`;
}
