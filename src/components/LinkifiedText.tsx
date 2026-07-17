import React from 'react';
import { linkifySegments } from '@/utils/linkify';

interface LinkifiedTextProps {
    text: string;
    linkClassName?: string;
    onLinkPointerDown?: (e: React.PointerEvent<HTMLAnchorElement>) => void;
}

export function LinkifiedText({ text, linkClassName, onLinkPointerDown }: LinkifiedTextProps) {
    const segments = linkifySegments(text);

    return (
        <>
            {segments.map((segment, index) =>
                segment.type === 'link' ? (
                    <a
                        key={index}
                        href={segment.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onPointerDown={onLinkPointerDown}
                        onClick={(e) => e.stopPropagation()}
                        className={linkClassName ?? 'text-[#7c6cd4] underline hover:text-[#6b59c9]'}
                    >
                        {segment.value}
                    </a>
                ) : (
                    <React.Fragment key={index}>{segment.value}</React.Fragment>
                )
            )}
        </>
    );
}
