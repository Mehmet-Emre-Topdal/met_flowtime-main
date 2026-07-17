export interface TextSegment {
    type: 'text' | 'link';
    value: string;
    href?: string;
}

const URL_REGEX = /(https?:\/\/\S+|www\.\S+)/gi;
const TRAILING_PUNCTUATION_REGEX = /[).,;:!?\]}"'>]+$/;

export function linkifySegments(text: string): TextSegment[] {
    const segments: TextSegment[] = [];
    let lastIndex = 0;

    for (const match of text.matchAll(URL_REGEX)) {
        const start = match.index ?? 0;
        let raw = match[0];
        const trailing = raw.match(TRAILING_PUNCTUATION_REGEX)?.[0] ?? '';
        if (trailing) raw = raw.slice(0, raw.length - trailing.length);
        if (!raw) continue;

        if (start > lastIndex) segments.push({ type: 'text', value: text.slice(lastIndex, start) });

        const href = raw.toLowerCase().startsWith('http') ? raw : `https://${raw}`;
        segments.push({ type: 'link', value: raw, href });
        lastIndex = start + raw.length;
    }

    if (lastIndex < text.length) segments.push({ type: 'text', value: text.slice(lastIndex) });

    return segments;
}
