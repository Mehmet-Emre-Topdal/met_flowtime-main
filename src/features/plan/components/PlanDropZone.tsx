import React from 'react';
import { useDroppable } from '@dnd-kit/core';

interface PlanDropZoneProps {
    id: string;
    className: string;
    activeClassName?: string;
    children: React.ReactNode;
    onClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
}

const PlanDropZone = ({ id, className, activeClassName = 'outline-2 outline-dashed outline-[#7c6cd4]/60 -outline-offset-2 bg-[#7c6cd4]/[0.07]', children, onClick }: PlanDropZoneProps) => {
    const { isOver, setNodeRef } = useDroppable({ id });
    return (
        <div ref={setNodeRef} onClick={onClick} className={`${className} ${isOver ? activeClassName : ''}`}>
            {children}
        </div>
    );
};

export default PlanDropZone;
