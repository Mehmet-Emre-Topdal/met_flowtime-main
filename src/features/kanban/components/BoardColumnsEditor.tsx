import React from 'react';
import { InputText } from 'primereact/inputtext';
import { useTranslation } from 'react-i18next';
import { BOARD_COLUMN_COLORS, BoardColumn, MAX_BOARD_COLUMNS, MIN_BOARD_COLUMNS } from '@/types/config';
import { DONE_STATUS, TODO_STATUS } from '@/types/task';
import { DEFAULT_COLUMN_LABEL_KEYS, normalizeBoardColumns } from '../hooks/useBoardColumns';

interface BoardColumnsEditorProps {
    columns: BoardColumn[];
    onChange: (columns: BoardColumn[]) => void;
    taskCountByColumn: Record<string, number>;
}

const createColumnId = (columns: BoardColumn[]) => {
    const usedIds = new Set(columns.map((column) => column.id));
    let suffix = 1;
    while (usedIds.has(`col_${suffix}`)) suffix += 1;
    return `col_${suffix}`;
};

const isFixedColumn = (columnId: string) => columnId === TODO_STATUS || columnId === DONE_STATUS;

const BoardColumnsEditor: React.FC<BoardColumnsEditorProps> = ({ columns, onChange, taskCountByColumn }) => {
    const { t } = useTranslation();

    const setColumns = (nextColumns: BoardColumn[]) => {
        onChange(normalizeBoardColumns(nextColumns));
    };

    const updateColumn = (columnId: string, changes: Partial<BoardColumn>) => {
        setColumns(columns.map((column) => (column.id === columnId ? { ...column, ...changes } : column)));
    };

    const cycleColumnColor = (column: BoardColumn) => {
        const currentIndex = BOARD_COLUMN_COLORS.indexOf(column.color);
        updateColumn(column.id, { color: BOARD_COLUMN_COLORS[(currentIndex + 1) % BOARD_COLUMN_COLORS.length] });
    };

    const moveColumn = (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (isFixedColumn(columns[targetIndex].id)) return;
        const nextColumns = [...columns];
        [nextColumns[index], nextColumns[targetIndex]] = [nextColumns[targetIndex], nextColumns[index]];
        setColumns(nextColumns);
    };

    const removeColumn = (columnId: string) => {
        if (columns.length <= MIN_BOARD_COLUMNS) return;
        setColumns(columns.filter((column) => column.id !== columnId));
    };

    const addColumn = () => {
        if (columns.length >= MAX_BOARD_COLUMNS) return;
        const newColumn: BoardColumn = {
            id: createColumnId(columns),
            title: '',
            color: BOARD_COLUMN_COLORS[columns.length % BOARD_COLUMN_COLORS.length],
        };
        setColumns([...columns.slice(0, -1), newColumn, columns[columns.length - 1]]);
    };

    return (
        <div className="flex flex-col gap-4">
            <header className="flex items-start justify-between gap-3">
                <p className="text-xs text-[#6b6b75]">{t("board.columnsDesc")}</p>
                <span className="text-xs font-semibold text-[#7c6cd4] bg-[#7c6cd4]/10 rounded-full px-2.5 py-1 shrink-0">
                    {t("board.columnCount", { count: columns.length, max: MAX_BOARD_COLUMNS })}
                </span>
            </header>

            <div className="flex flex-col gap-2">
                {columns.map((column, index) => {
                    const fixed = isFixedColumn(column.id);
                    const canMoveUp = !fixed && !isFixedColumn(columns[index - 1].id);
                    const canMoveDown = !fixed && !isFixedColumn(columns[index + 1].id);
                    return (
                        <div key={column.id} className="flex items-center gap-2 bg-[#f4f4f7] p-2 rounded-lg border border-[#ededf2]">
                            <button
                                type="button"
                                onClick={() => cycleColumnColor(column)}
                                title={t("board.changeColor")}
                                className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#e6e6ec] shrink-0"
                            >
                                <span className="w-3 h-3 rounded-full" style={{ background: column.color }} />
                            </button>
                            <InputText
                                value={column.title}
                                placeholder={t(DEFAULT_COLUMN_LABEL_KEYS[column.id] ?? 'board.untitledColumn')}
                                onChange={(e) => updateColumn(column.id, { title: e.target.value })}
                                className="flex-1 min-w-0 bg-[#ffffff] border-[#ededf2] text-[#1d1d22] text-sm py-1.5"
                            />
                            <span className="text-[11px] text-[#9494a0] w-14 text-right shrink-0">
                                {t("board.taskCount", { count: taskCountByColumn[column.id] ?? 0 })}
                            </span>
                            {fixed ? (
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9494a0] w-[84px] text-center shrink-0">
                                    {t(column.id === TODO_STATUS ? "board.firstColumn" : "board.lastColumn")}
                                </span>
                            ) : (
                                <div className="flex items-center gap-0.5 w-[84px] justify-end shrink-0">
                                    <button
                                        type="button"
                                        disabled={!canMoveUp}
                                        onClick={() => moveColumn(index, -1)}
                                        title={t("board.moveUp")}
                                        className="w-7 h-7 flex items-center justify-center rounded-md text-[#6b6b75] hover:bg-[#e6e6ec] disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        <i className="pi pi-arrow-up text-[10px]" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!canMoveDown}
                                        onClick={() => moveColumn(index, 1)}
                                        title={t("board.moveDown")}
                                        className="w-7 h-7 flex items-center justify-center rounded-md text-[#6b6b75] hover:bg-[#e6e6ec] disabled:opacity-30 disabled:hover:bg-transparent"
                                    >
                                        <i className="pi pi-arrow-down text-[10px]" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => removeColumn(column.id)}
                                        title={t("board.removeColumn")}
                                        className="w-7 h-7 flex items-center justify-center rounded-md text-[#9494a0] hover:bg-red-500/15 hover:text-red-500"
                                    >
                                        <i className="pi pi-trash text-[10px]" />
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            <button
                type="button"
                onClick={addColumn}
                disabled={columns.length >= MAX_BOARD_COLUMNS}
                className="flex items-center justify-center gap-2 py-2 rounded-lg border border-dashed border-[#d8d8e0] text-xs font-semibold text-[#6b6b75] hover:border-[#7c6cd4] hover:text-[#7c6cd4] transition-colors disabled:opacity-40 disabled:hover:border-[#d8d8e0] disabled:hover:text-[#6b6b75]"
            >
                <i className="pi pi-plus text-[10px]" />
                {t("board.addColumn")}
            </button>
            <p className="text-[11px] text-[#9494a0]">{t("board.removeHint")}</p>
        </div>
    );
};

export default BoardColumnsEditor;
