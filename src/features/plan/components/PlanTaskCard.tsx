import React from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { TaskDto } from '@/types/task';

export type PlanTaskCardVariant = 'pool' | 'late' | 'week' | 'month' | 'repeat';

export const BEFORE_TASK_DROP_PREFIX = 'before:';

interface PlanTaskCardProps {
    task: TaskDto;
    variant: PlanTaskCardVariant;
    collectionName: string;
    collectionColor: string;
    subtitle?: string;
    isDone: boolean;
    onOpen: () => void;
    onDelete?: () => void;
    onRemoveDate?: () => void;
    editLabel?: string;
    deleteLabel?: string;
    removeDateLabel?: string;
}

interface CardActionProps {
    icon: string;
    label?: string;
    onPress: () => void;
    hoverClassName: string;
}

const CardAction = ({ icon, label, onPress, hoverClassName }: CardActionProps) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); onPress(); }}
        className={`w-5 h-5 shrink-0 rounded-md flex items-center justify-center text-[#9a9aa4] hover:bg-[#f1f1f5] ${hoverClassName}`}
    >
        <i className={`pi ${icon} text-[10px]`} />
    </button>
);

const PlanTaskCard = ({
    task,
    variant,
    collectionName,
    collectionColor,
    subtitle,
    isDone,
    onOpen,
    onDelete,
    onRemoveDate,
    editLabel,
    deleteLabel,
    removeDateLabel,
}: PlanTaskCardProps) => {
    const isRepeating = task.repeat !== null || task.resetWeekly;
    const { attributes, listeners, setNodeRef: setDraggableRef, isDragging } = useDraggable({ id: task.id, disabled: isRepeating });
    const isCalendarCard = variant === 'week' || variant === 'month';
    const { setNodeRef: setDroppableRef, isOver } = useDroppable({
        id: `${BEFORE_TASK_DROP_PREFIX}${task.id}`,
        disabled: !isCalendarCard || isDragging,
    });
    const setNodeRef = (node: HTMLElement | null) => {
        setDraggableRef(node);
        setDroppableRef(node);
    };
    const handleCardClick = (event: React.MouseEvent) => {
        event.stopPropagation();
        onOpen();
    };
    const dragProps = { ref: setNodeRef, ...attributes, ...listeners, onClick: handleCardClick };
    const cursorClass = isRepeating ? 'cursor-pointer' : 'cursor-grab';
    const dimmed = isDragging ? 'opacity-30' : '';
    const titleTone = isDone ? 'text-[#8a8a94] line-through' : 'text-[#1d1d22]';
    const insertIndicator = isOver ? (
        <span className={`absolute left-0 right-0 h-[3px] rounded-full bg-[#7c6cd4] pointer-events-none ${variant === 'month' ? '-top-[3px]' : '-top-[5px]'}`} />
    ) : null;

    const actions = (
        <div className="flex md:hidden md:group-hover:flex md:group-focus-within:flex items-center gap-0.5 shrink-0">
            <CardAction icon="pi-pencil" label={editLabel} onPress={onOpen} hoverClassName="hover:text-[#4a3ba6]" />
            {onDelete && <CardAction icon="pi-trash" label={deleteLabel} onPress={onDelete} hoverClassName="hover:text-[#c25555]" />}
            {onRemoveDate && <CardAction icon="pi-times" label={removeDateLabel} onPress={onRemoveDate} hoverClassName="hover:text-[#c25555]" />}
        </div>
    );

    if (variant === 'month') {
        return (
            <div
                {...dragProps}
                className={`relative flex items-center gap-1.5 px-1.5 py-[3px] rounded-md border border-[#ececf2] ${cursorClass} touch-manipulation ${isDone ? 'bg-[#f3f3f6]' : 'bg-[#ffffff]'} ${dimmed}`}
            >
                {insertIndicator}
                <span className="w-[7px] h-[7px] rounded-[2px] shrink-0" style={{ background: collectionColor }} />
                <span className={`flex-1 min-w-0 truncate text-[11.5px] font-medium ${titleTone}`}>{task.title}</span>
            </div>
        );
    }

    if (variant === 'week' || variant === 'repeat') {
        const isRepeatCard = variant === 'repeat';
        return (
            <div
                {...dragProps}
                className={`group relative border rounded-[10px] pt-[9px] pr-2 pb-1.5 pl-2.5 ${cursorClass} touch-manipulation shadow-[0_1px_2px_rgba(20,20,40,0.04)] ${isRepeatCard ? 'bg-[#f8f7fd] border-[#e4e0f6]' : 'bg-[#ffffff] border-[#ececf2]'} ${dimmed}`}
            >
                {insertIndicator}
                <div className={`text-[12.5px] font-semibold leading-snug break-words ${titleTone}`}>{task.title}</div>
                <div className="flex items-center gap-1.5 mt-1.5">
                    {isRepeatCard
                        ? <i className="pi pi-replay text-[9px] text-[#7c6cd4] shrink-0" />
                        : <span className="w-[7px] h-[7px] rounded-[2px] shrink-0" style={{ background: collectionColor }} />}
                    <span className={`flex-1 min-w-0 truncate text-[11px] ${isRepeatCard ? 'text-[#6a5cc0]' : 'text-[#7a7a84]'}`}>
                        {subtitle ?? collectionName}
                    </span>
                    {actions}
                </div>
            </div>
        );
    }

    const isLate = variant === 'late';
    return (
        <div
            {...dragProps}
            className={`group flex items-start gap-[9px] px-[11px] py-[9px] rounded-[10px] border ${cursorClass} touch-manipulation shadow-[0_1px_2px_rgba(20,20,40,0.04)] ${isLate ? 'border-[#f1d6d6] bg-[#fff8f8]' : 'border-[#ececf2] bg-[#ffffff]'} ${dimmed}`}
        >
            {isRepeating
                ? <i className="pi pi-replay text-[10px] text-[#7c6cd4] shrink-0 mt-[3px]" />
                : <span className="w-[9px] h-[9px] rounded-[3px] shrink-0 mt-1" style={{ background: collectionColor }} />}
            <div className="flex-1 min-w-0">
                <div className="text-[13px] font-semibold text-[#1d1d22] leading-tight break-words">{task.title}</div>
                <div className={`text-[11.5px] mt-[3px] truncate ${isLate ? 'text-[#b03f3f]' : 'text-[#7a7a84]'}`}>{subtitle ?? collectionName}</div>
            </div>
            {actions}
        </div>
    );
};

export default PlanTaskCard;
