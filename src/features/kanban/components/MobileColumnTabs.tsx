import React from 'react';
import { useDroppable } from '@dnd-kit/core';

export const MOBILE_TAB_DROP_PREFIX = 'mobile-tab:';

interface MobileColumnTab {
    id: string;
    label: string;
    color: string;
    count: number;
}

interface MobileColumnTabsProps {
    tabs: MobileColumnTab[];
    activeIndex: number;
    onSelect: (index: number) => void;
}

const MobileColumnTabButton = ({ tab, isActive, onClick }: { tab: MobileColumnTab; isActive: boolean; onClick: () => void }) => {
    const { isOver, setNodeRef } = useDroppable({ id: `${MOBILE_TAB_DROP_PREFIX}${tab.id}` });

    return (
        <button
            ref={setNodeRef}
            type="button"
            onClick={onClick}
            className={`flex items-center gap-1.5 shrink-0 px-3 py-2 rounded-lg text-xs font-semibold transition-colors
                ${isOver
                    ? 'bg-[#7c6cd4]/15 text-[#7c6cd4] ring-1 ring-[#7c6cd4]/40'
                    : isActive
                        ? 'bg-[#ffffff] text-[#1d1d22] shadow-[0_1px_2px_rgba(20,20,40,0.08)]'
                        : 'text-[#6b6b75]'}`}
        >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: tab.color }} />
            <span className="max-w-[110px] truncate">{tab.label}</span>
            <span className="text-[10px] text-[#a0a0aa] bg-[#e4e4ea] rounded-full px-1.5">{tab.count}</span>
        </button>
    );
};

const MobileColumnTabs = ({ tabs, activeIndex, onSelect }: MobileColumnTabsProps) => (
    <div className="md:hidden flex gap-1 p-1 rounded-xl bg-[#f0f0f4] overflow-x-auto no-scrollbar">
        {tabs.map((tab, index) => (
            <MobileColumnTabButton key={tab.id} tab={tab} isActive={index === activeIndex} onClick={() => onSelect(index)} />
        ))}
    </div>
);

export default MobileColumnTabs;
