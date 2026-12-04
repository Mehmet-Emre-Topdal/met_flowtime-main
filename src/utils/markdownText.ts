export function stripMarkdown(text: string): string {
    return text
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 $2')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
        .replace(/^\s*[-*+]\s+/gm, '')
        .replace(/^\s*>\s?/gm, '')
        .replace(/(\*\*|__)(.+?)\1/g, '$2')
        .replace(/(\*|_)(.+?)\1/g, '$2')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\\([\\`*_{}\[\]()#+\-.!>|~])/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

const LIST_ITEM_LINE = /^\s*([-*+]|\d+[.)])\s/;

export function plainLinesToParagraphs(text: string): string {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const result: string[] = [];
    let insideCodeFence = false;

    lines.forEach((line, index) => {
        result.push(line);
        if (line.trim().startsWith('```')) insideCodeFence = !insideCodeFence;
        const nextLine = lines[index + 1];
        if (insideCodeFence || nextLine === undefined) return;
        if (line.trim() === '' || nextLine.trim() === '') return;
        if (LIST_ITEM_LINE.test(line) && (LIST_ITEM_LINE.test(nextLine) || /^\s{2,}\S/.test(nextLine))) return;
        if (line.trim().startsWith('|') && nextLine.trim().startsWith('|')) return;
        result.push('');
    });

    return result.join('\n');
}

const HTML_ENTITY_MAP: Record<string, string> = {
    '&gt;': '>',
    '&lt;': '<',
    '&quot;': '"',
    '&#39;': "'",
    '&#x27;': "'",
    '&nbsp;': ' ',
    '&amp;': '&',
};

export function normalizeEditorMarkdown(markdown: string): string {
    return markdown
        .replace(/&(gt|lt|quot|#39|#x27|nbsp|amp);/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity)
        .trimEnd();
}
