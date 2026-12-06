import React from 'react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { TaskList } from '@tiptap/extension-task-list';
import { TaskItem } from '@tiptap/extension-task-item';
import { Placeholder } from '@tiptap/extensions';
import { useTranslation } from 'react-i18next';
import { normalizeEditorMarkdown, plainLinesToParagraphs } from '@/utils/markdownText';

interface MarkdownEditorProps {
    value: string;
    onChange: (value: string) => void;
    minHeight?: number;
}

interface ToolbarButton {
    key: string;
    titleKey: string;
    content: React.ReactNode;
    isActive: (editor: Editor) => boolean;
    run: (editor: Editor) => void;
}

const toggleLink = (editor: Editor, promptText: string) => {
    if (editor.isActive('link')) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run();
        return;
    }
    const url = window.prompt(promptText, 'https://');
    if (url === null || url.trim() === '' || url.trim() === 'https://') return;
    editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
};

export default function MarkdownEditor({ value, onChange, minHeight = 260 }: MarkdownEditorProps) {
    const { t } = useTranslation();

    const editor = useEditor({
        immediatelyRender: false,
        shouldRerenderOnTransaction: true,
        extensions: [
            StarterKit.configure({
                heading: { levels: [1, 2, 3] },
                link: { openOnClick: true, autolink: true, defaultProtocol: 'https' },
            }),
            TaskList,
            TaskItem.configure({ nested: true }),
            Placeholder.configure({ placeholder: t('markdown.placeholder') }),
            Markdown,
        ],
        content: plainLinesToParagraphs(value),
        contentType: 'markdown',
        editorProps: {
            attributes: { class: 'markdown-body rich-editor__content' },
        },
        onUpdate: ({ editor: updatedEditor }) => onChange(normalizeEditorMarkdown(updatedEditor.getMarkdown())),
    });

    const toolbarButtons: ToolbarButton[] = [
        {
            key: 'heading',
            titleKey: 'markdown.heading',
            content: <span className="text-[13px] font-bold">H</span>,
            isActive: (e) => e.isActive('heading', { level: 2 }),
            run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
            key: 'bold',
            titleKey: 'markdown.bold',
            content: <span className="text-[13px] font-bold">B</span>,
            isActive: (e) => e.isActive('bold'),
            run: (e) => e.chain().focus().toggleBold().run(),
        },
        {
            key: 'italic',
            titleKey: 'markdown.italic',
            content: <span className="text-[13px] font-bold italic font-serif">I</span>,
            isActive: (e) => e.isActive('italic'),
            run: (e) => e.chain().focus().toggleItalic().run(),
        },
        {
            key: 'strike',
            titleKey: 'markdown.strike',
            content: <span className="text-[13px] font-bold line-through">S</span>,
            isActive: (e) => e.isActive('strike'),
            run: (e) => e.chain().focus().toggleStrike().run(),
        },
        {
            key: 'bulletList',
            titleKey: 'markdown.bulletList',
            content: <i className="pi pi-list text-xs" />,
            isActive: (e) => e.isActive('bulletList'),
            run: (e) => e.chain().focus().toggleBulletList().run(),
        },
        {
            key: 'orderedList',
            titleKey: 'markdown.orderedList',
            content: <span className="text-[11px] font-bold">1.</span>,
            isActive: (e) => e.isActive('orderedList'),
            run: (e) => e.chain().focus().toggleOrderedList().run(),
        },
        {
            key: 'taskList',
            titleKey: 'markdown.checkList',
            content: <i className="pi pi-check-square text-xs" />,
            isActive: (e) => e.isActive('taskList'),
            run: (e) => e.chain().focus().toggleTaskList().run(),
        },
        {
            key: 'blockquote',
            titleKey: 'markdown.quote',
            content: <i className="pi pi-align-left text-xs" />,
            isActive: (e) => e.isActive('blockquote'),
            run: (e) => e.chain().focus().toggleBlockquote().run(),
        },
        {
            key: 'code',
            titleKey: 'markdown.code',
            content: <i className="pi pi-code text-xs" />,
            isActive: (e) => e.isActive('code'),
            run: (e) => e.chain().focus().toggleCode().run(),
        },
        {
            key: 'link',
            titleKey: 'markdown.link',
            content: <i className="pi pi-link text-xs" />,
            isActive: (e) => e.isActive('link'),
            run: (e) => toggleLink(e, t('markdown.linkPrompt')),
        },
    ];

    return (
        <div className="rich-editor rounded-lg border border-[#ededf2] bg-[#ffffff] overflow-hidden focus-within:border-[#7c6cd4]">
            <div className="flex items-center gap-0.5 px-1.5 py-1 border-b border-[#ededf2] bg-[#f8f8fa] flex-wrap">
                {toolbarButtons.map((button) => {
                    const active = editor ? button.isActive(editor) : false;
                    return (
                        <button
                            key={button.key}
                            type="button"
                            title={t(button.titleKey)}
                            disabled={!editor}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => editor && button.run(editor)}
                            className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors ${active
                                ? 'bg-[#7c6cd4]/15 text-[#7c6cd4]'
                                : 'text-[#6b6b75] hover:bg-[#ebebf0] hover:text-[#1d1d22]'}`}
                        >
                            {button.content}
                        </button>
                    );
                })}
            </div>
            <div
                className="px-4 py-3 cursor-text overflow-y-auto max-h-[60vh]"
                style={{ minHeight }}
                onClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const selection = window.getSelection();
                    const hasSelectionInsideEditor = !!selection && !selection.isCollapsed
                        && (e.currentTarget.contains(selection.anchorNode) || e.currentTarget.contains(selection.focusNode));
                    if (!hasSelectionInsideEditor) editor?.commands.focus('end');
                }}
            >
                <EditorContent editor={editor} />
            </div>
        </div>
    );
}
