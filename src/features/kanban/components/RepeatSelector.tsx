import React from 'react';
import { useTranslation } from 'react-i18next';
import { TaskRepeat } from '@/types/task';

interface RepeatSelectorProps {
    value: TaskRepeat | null;
    onChange: (repeat: TaskRepeat | null) => void;
}

const REPEAT_OPTIONS: { value: TaskRepeat | null; labelKey: string }[] = [
    { value: null, labelKey: 'tasks.repeatNone' },
    { value: 'daily', labelKey: 'tasks.repeatDaily' },
    { value: 'weekdays', labelKey: 'tasks.repeatWeekdays' },
];

const RepeatSelector = ({ value, onChange }: RepeatSelectorProps) => {
    const { t } = useTranslation();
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
                            onClick={() => onChange(option.value)}
                            className={`flex-1 px-2 py-1.5 text-xs rounded-[7px] transition-colors ${isActive
                                ? 'bg-[#ffffff] text-[#4a3ba6] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                                : 'text-[#5d5d68] font-medium hover:text-[#1d1d22]'}`}
                        >
                            {t(option.labelKey)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default RepeatSelector;
