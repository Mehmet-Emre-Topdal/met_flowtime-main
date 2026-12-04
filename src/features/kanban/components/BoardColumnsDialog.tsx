import React, { useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { confirmDialog } from 'primereact/confirmdialog';
import { useTranslation } from 'react-i18next';
import { dialogPt } from '@/utils/dialogStyles';
import { BoardColumn } from '@/types/config';
import { TaskDto } from '@/types/task';
import { useCollections } from '@/features/collections/hooks/useCollections';
import { useUpdateCollectionMutation } from '@/features/collections/api/collectionsApi';
import { useArchiveTasksMutation } from '../api/tasksApi';
import { normalizeBoardColumns } from '../hooks/useBoardColumns';
import BoardColumnsEditor from './BoardColumnsEditor';

interface BoardColumnsDialogProps {
    visible: boolean;
    onHide: () => void;
    boardTasks: TaskDto[];
    columnIdOfTask: (task: TaskDto) => string;
}

const BoardColumnsDialog = ({ visible, onHide, boardTasks, columnIdOfTask }: BoardColumnsDialogProps) => {
    const { t } = useTranslation();
    const { selectedCollection } = useCollections();
    const [updateCollection, { isLoading: isSavingColumns }] = useUpdateCollectionMutation();
    const [archiveTasks, { isLoading: isArchivingTasks }] = useArchiveTasksMutation();
    const [draftColumns, setDraftColumns] = useState<BoardColumn[]>(() => normalizeBoardColumns(selectedCollection?.boardColumns));

    const taskCountByColumn = boardTasks.reduce<Record<string, number>>((counts, task) => {
        const columnId = columnIdOfTask(task);
        counts[columnId] = (counts[columnId] ?? 0) + 1;
        return counts;
    }, {});

    const saveColumns = async (tasksToDelete: TaskDto[]) => {
        if (!selectedCollection) return;
        try {
            if (tasksToDelete.length > 0) {
                await archiveTasks({ taskIds: tasksToDelete.map((task) => task.id) }).unwrap();
            }
            await updateCollection({ collectionId: selectedCollection.id, updates: { boardColumns: draftColumns } }).unwrap();
            onHide();
        } catch (e) {
            console.error(e);
        }
    };

    const handleSave = () => {
        const remainingColumnIds = new Set(draftColumns.map((column) => column.id));
        const tasksToDelete = boardTasks.filter((task) => !remainingColumnIds.has(columnIdOfTask(task)));
        if (tasksToDelete.length === 0) {
            saveColumns([]);
            return;
        }
        confirmDialog({
            message: t("board.removeColumnsConfirm", { count: tasksToDelete.length }),
            header: t("board.removeColumnsHeader"),
            icon: 'pi pi-exclamation-triangle',
            acceptClassName: 'confirm-danger-button px-4 py-2 rounded-lg ml-2',
            rejectClassName: 'border border-[#ededf2] text-[#9494a0] px-4 py-2 rounded-lg',
            acceptLabel: t("board.removeColumnsAccept"),
            rejectLabel: t("common.cancel"),
            accept: () => saveColumns(tasksToDelete),
        });
    };

    const isSaving = isSavingColumns || isArchivingTasks;

    return (
        <Dialog
            header={t("board.columnsDialogTitle", { board: selectedCollection?.name ?? '' })}
            visible={visible}
            onHide={onHide}
            className="w-[calc(100vw-24px)] max-w-xl bg-[#ffffff] border border-[#ededf2]"
            pt={dialogPt}
            footer={
                <div className="flex justify-end gap-3">
                    <Button label={t("common.cancel")} onClick={onHide} className="p-button-text text-[#6b6b75] hover:text-[#9494a0]" />
                    <Button
                        label={isSaving ? t("common.loading") : t("settings.saveChanges")}
                        onClick={handleSave}
                        disabled={isSaving || !selectedCollection}
                        className="btn-primary px-5"
                    />
                </div>
            }
        >
            <BoardColumnsEditor columns={draftColumns} onChange={setDraftColumns} taskCountByColumn={taskCountByColumn} />
        </Dialog>
    );
};

export default BoardColumnsDialog;
