import React from 'react';
import { useDroppable } from '@dnd-kit/core';

interface DroppableColumnProps {
    status: string;
    label: string;
    color: string;
    count: number;
    onClear: () => void;
    clearLabel: string;
    children: React.ReactNode;
}

const DroppableColumn = ({ status, label, color, count, onClear, clearLabel, children }: DroppableColumnProps) => {
    const { isOver, setNodeRef } = useDroppable({ id: status });

    return (
        <div
            ref={setNodeRef}
            className={`flex flex-col gap-2.5 px-3 pt-3 pb-4 rounded-[14px] min-h-[400px] transition-colors duration-200
                ${isOver
                    ? 'bg-[#7c6cd4]/8 ring-1 ring-[#7c6cd4]/30'
                    : 'bg-[#f0f0f4]'
                }`}
        >
            <div className="flex items-center gap-2 px-1.5 pb-3">
                <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: color }}
                />
                <span className="text-[13px] font-semibold text-[#46464f] truncate">{label}</span>
                <span className="text-xs text-[#a0a0aa] font-semibold bg-[#e4e4ea] rounded-full px-2 py-px">
                    {count}
                </span>
                {count > 0 && (
                    <button
                        type="button"
                        onClick={onClear}
                        title={clearLabel}
                        className="ml-auto flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-semibold text-[#9494a0] hover:bg-red-500/10 hover:text-red-500 transition-colors"
                    >
                        <i className="pi pi-trash text-[10px]" />
                        <span className="hidden sm:inline">{clearLabel}</span>
                    </button>
                )}
            </div>
            <div className="flex flex-col gap-2.5 flex-1">{children}</div>
        </div>
    );
};

export default DroppableColumn;
