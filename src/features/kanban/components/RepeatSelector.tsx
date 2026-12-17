import React from 'react';
import { useTranslation } from 'react-i18next';
import { TaskRepeat } from '@/types/task';
import { WEEK_DAY_NUMBERS } from '@/features/kanban/utils/taskSchedule';

interface RepeatSelectorProps {
    value: TaskRepeat | null;
    days: number[];
    onChange: (repeat: TaskRepeat | null, days: number[]) => void;
}

const REPEAT_OPTIONS: { value: TaskRepeat | null; labelKey: string }[] = [
    { value: null, labelKey: 'tasks.repeatNone' },
    { value: 'daily', labelKey: 'tasks.repeatDaily' },
    { value: 'weekdays', labelKey: 'tasks.repeatWeekdays' },
    { value: 'weekly', labelKey: 'tasks.repeatWeekly' },
];

const RepeatSelector = ({ value, days, onChange }: RepeatSelectorProps) => {
    const { t } = useTranslation();

    const selectRepeat = (repeat: TaskRepeat | null) => {
        if (repeat !== 'weekly') return onChange(repeat, []);
        onChange('weekly', days.length > 0 ? days : [new Date().getDay()]);
    };

    const toggleDay = (day: number) => {
        const nextDays = days.includes(day) ? days.filter((selectedDay) => selectedDay !== day) : [...days, day];
        if (nextDays.length === 0) return;
        onChange('weekly', nextDays.sort((a, b) => a - b));
    };

    return (
        <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#6b6b75] font-medium">{t('tasks.repeatLabel')}</span>
                <i className="pi pi-question-circle text-[#c4c4cc] text-[11px] cursor-help" title={t('tasks.repeatHint')} />
            </div>
            <div className="flex gap-1 bg-[#ececf1] p-1 rounded-[9px]">
                {REPEAT_OPTIONS.map((option) => {
                    const isActive = option.value === value;
                    return (
                        <button
                            key={option.labelKey}
                            type="button"
                            onClick={() => selectRepeat(option.value)}
                            className={`flex-1 px-2 py-1.5 text-xs rounded-[7px] transition-colors ${isActive
                                ? 'bg-[#ffffff] text-[#4a3ba6] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                                : 'text-[#5d5d68] font-medium hover:text-[#1d1d22]'}`}
                        >
                            {t(option.labelKey)}
                        </button>
                    );
                })}
            </div>
            {value === 'weekly' && (
                <div className="flex gap-1">
                    {WEEK_DAY_NUMBERS.map((day) => {
                        const isSelected = days.includes(day);
                        return (
                            <button
                                key={day}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => toggleDay(day)}
                                className={`flex-1 py-1.5 text-[11px] rounded-[7px] border transition-colors ${isSelected
                                    ? 'bg-[#7c6cd4] border-[#7c6cd4] text-[#ffffff] font-semibold'
                                    : 'bg-[#ffffff] border-[#ededf2] text-[#5d5d68] font-medium hover:border-[#7c6cd4]'}`}
                            >
                                {t(`tasks.weekdayShort.${day}`)}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default RepeatSelector;
