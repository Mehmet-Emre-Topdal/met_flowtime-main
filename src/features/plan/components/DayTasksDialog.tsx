import React from 'react';
import { Dialog } from 'primereact/dialog';
import { useTranslation } from 'react-i18next';
import { TaskDto } from '@/types/task';
import { dialogPt } from '@/utils/dialogStyles';
import { stripMarkdown } from '@/utils/markdownText';
import { isRepeatingTask, repeatLabel } from '@/features/kanban/utils/taskSchedule';
import { daysFromToday, fullDayLabel, relativeDayLabel } from '../planDates';

interface CollectionInfo {
    name: string;
    color: string;
}

interface DayTasksDialogProps {
    dateKey: string | null;
    todayKey: string;
    plannedTasks: TaskDto[];
    repeatingTasks: TaskDto[];
    collectionInfo: (task: TaskDto) => CollectionInfo;
    isTaskDoneOnDay: (task: TaskDto) => boolean;
    onHide: () => void;
    onOpenTask: (task: TaskDto) => void;
    onDeleteTask: (task: TaskDto) => void;
    onToggleDone: (task: TaskDto) => void;
    onOpenWeek?: () => void;
}

const DayTasksDialog = ({
    dateKey,
    todayKey,
    plannedTasks,
    repeatingTasks,
    collectionInfo,
    isTaskDoneOnDay,
    onHide,
    onOpenTask,
    onDeleteTask,
    onToggleDone,
    onOpenWeek,
}: DayTasksDialogProps) => {
    const { t } = useTranslation();
    if (!dateKey) return null;

    const dayOffset = daysFromToday(dateKey, todayKey);
    const relativeLabel = Math.abs(dayOffset) <= 1 ? relativeDayLabel(dateKey, todayKey) : null;
    const canToggleRepeating = dayOffset === 0;
    const totalCount = plannedTasks.length + repeatingTasks.length;
    const doneCount = [...plannedTasks, ...(canToggleRepeating ? repeatingTasks : [])].filter(isTaskDoneOnDay).length;

    const renderRow = (task: TaskDto, canToggle: boolean) => {
        const info = collectionInfo(task);
        const isDone = isTaskDoneOnDay(task);
        const descriptionPreview = stripMarkdown(task.description);
        const repeating = isRepeatingTask(task);
        const meta = repeating ? [repeatLabel(task, t), info.name].filter(Boolean).join(' · ') : info.name;
        return (
            <li
                key={task.id}
                className="group flex items-start gap-3 px-3 py-2.5 rounded-xl border border-[#ececf2] bg-[#ffffff] hover:border-[#dcd7f3] transition-colors"
            >
                <button
                    type="button"
                    disabled={!canToggle}
                    onClick={() => onToggleDone(task)}
                    aria-label={isDone ? 'Tamamlanmadı olarak işaretle' : 'Tamamlandı olarak işaretle'}
                    className={`mt-0.5 w-[18px] h-[18px] shrink-0 rounded-[5px] border-[1.5px] flex items-center justify-center transition-colors ${isDone
                        ? 'bg-[#3f9d77] border-[#3f9d77] text-white'
                        : 'border-[#cfcfd8] bg-[#ffffff] hover:border-[#3f9d77]'} ${canToggle ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                >
                    {isDone && <i className="pi pi-check text-[9px]" />}
                </button>
                <button type="button" onClick={() => onOpenTask(task)} className="flex-1 min-w-0 text-left">
                    <div className={`text-[13.5px] font-semibold leading-snug break-words ${isDone ? 'text-[#8a8a94] line-through' : 'text-[#1d1d22]'}`}>
                        {task.title}
                    </div>
                    {descriptionPreview && (
                        <div className="text-xs text-[#7a7a84] mt-0.5 truncate">{descriptionPreview}</div>
                    )}
                    <div className="flex items-center gap-1.5 mt-1">
                        {repeating
                            ? <i className="pi pi-replay text-[9px] text-[#7c6cd4]" />
                            : <span className="w-[7px] h-[7px] rounded-[2px] shrink-0" style={{ background: info.color }} />}
                        <span className={`text-[11px] truncate ${repeating ? 'text-[#6a5cc0]' : 'text-[#7a7a84]'}`}>{meta}</span>
                    </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
                    <button
                        type="button"
                        onClick={() => onOpenTask(task)}
                        aria-label={t('tasks.editTask')}
                        title={t('tasks.editTask')}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#9a9aa4] hover:bg-[#f1f1f5] hover:text-[#4a3ba6]"
                    >
                        <i className="pi pi-pencil text-[11px]" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onDeleteTask(task)}
                        aria-label={t('common.delete')}
                        title={t('common.delete')}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#9a9aa4] hover:bg-[#fdf1f1] hover:text-[#c25555]"
                    >
                        <i className="pi pi-trash text-[11px]" />
                    </button>
                </div>
            </li>
        );
    };

    return (
        <Dialog
            visible
            onHide={onHide}
            dismissableMask
            header={
                <div className="flex flex-col">
                    <span className="text-[17px] font-bold text-[#1d1d22]">
                        {relativeLabel ? `${relativeLabel} · ` : ''}{fullDayLabel(dateKey)}
                    </span>
                    <span className="text-xs font-medium text-[#7a7a84] mt-0.5">
                        {totalCount === 0 ? 'Bu gün için görev yok' : `${totalCount} görev · ${doneCount} tamamlandı`}
                    </span>
                </div>
            }
            className="w-[calc(100vw-24px)] max-w-xl bg-[#ffffff] border border-[#ededf2]"
            pt={dialogPt}
        >
            <div className="flex flex-col gap-4">
                {plannedTasks.length > 0 && (
                    <section>
                        <div className="text-[11px] font-bold tracking-[0.06em] text-[#6b6b75] mb-2">PLANLANANLAR</div>
                        <ul className="flex flex-col gap-2">{plannedTasks.map((task) => renderRow(task, true))}</ul>
                    </section>
                )}
                {repeatingTasks.length > 0 && (
                    <section>
                        <div className="text-[11px] font-bold tracking-[0.06em] text-[#6a5cc0] mb-2">TEKRARLAYANLAR</div>
                        <ul className="flex flex-col gap-2">{repeatingTasks.map((task) => renderRow(task, canToggleRepeating))}</ul>
                    </section>
                )}
                {totalCount === 0 && (
                    <div className="border border-dashed border-[#dcdce5] rounded-xl py-8 px-4 text-center text-[13px] text-[#8a8a94]">
                        Bu güne henüz görev planlanmadı. Tarihsiz görevlerden birini takvimde bu güne sürükleyebilirsin.
                    </div>
                )}
                {onOpenWeek && (
                    <button
                        type="button"
                        onClick={onOpenWeek}
                        className="self-start text-[13px] font-semibold text-[#5a4bb0] px-2 py-1 -ml-2 rounded-md hover:bg-[#f0eefa]"
                    >
                        Haftayı aç →
                    </button>
                )}
            </div>
        </Dialog>
    );
};

export default DayTasksDialog;
