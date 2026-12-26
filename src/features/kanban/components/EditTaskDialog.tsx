import React from 'react';
import { Dialog } from 'primereact/dialog';
import { dialogPt } from '@/utils/dialogStyles';
import { InputText } from 'primereact/inputtext';
import { InputNumber } from 'primereact/inputnumber';
import { Checkbox } from 'primereact/checkbox';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import { useTranslation } from 'react-i18next';
import { useCollections } from '@/features/collections/hooks/useCollections';
import MarkdownEditor from '@/components/markdown/MarkdownEditor';
import type { EditingTask } from '../hooks/useTaskCRUD';
import RepeatSelector from './RepeatSelector';

interface CollectionOption {
    label: string;
    value: string;
    color: string;
}

interface EditTaskDialogProps {
    visible: boolean;
    onHide: () => void;
    editingTask: EditingTask | null;
    setEditingTask: React.Dispatch<React.SetStateAction<EditingTask | null>>;
    onSaveEdit: () => void;
    onDelete?: () => void;
    submitting?: boolean;
}

const EditTaskDialog = ({ visible, onHide, editingTask, setEditingTask, onSaveEdit, onDelete, submitting = false }: EditTaskDialogProps) => {
    const { t } = useTranslation();
    const { collections } = useCollections();
    const isNewTask = editingTask?.id === null;

    const collectionOptions: CollectionOption[] = collections.map((collection) => ({
        label: collection.name,
        value: collection.id,
        color: collection.color,
    }));

    const collectionItemTemplate = (option: CollectionOption) => (
        <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: option.color }} />
            <span>{option.label}</span>
        </div>
    );

    return (
        <Dialog
            header={isNewTask ? t("tasks.newTask") : t("tasks.editTask")}
            visible={visible}
            onHide={onHide}
            className="w-[calc(100vw-24px)] max-w-5xl bg-[#ffffff] border border-[#ededf2]"
            pt={dialogPt}
        >
            {editingTask && (
                <div className="flex flex-col lg:flex-row gap-6 mt-2">
                    <div className="flex flex-col gap-5 flex-1 min-w-0">
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs text-[#6b6b75] font-medium">{t("tasks.titleLabel")}</label>
                            <InputText
                                value={editingTask.title}
                                onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                                onKeyDown={(e) => e.key === 'Enter' && !submitting && onSaveEdit()}
                                className="bg-[#f4f4f7] border-[#ededf2] text-[#1d1d22] text-base font-semibold focus:border-[#3f9d77]"
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs text-[#6b6b75] font-medium">{t("tasks.descriptionLabel")}</label>
                            <MarkdownEditor
                                value={editingTask.description}
                                onChange={(description) => setEditingTask({ ...editingTask, description })}
                                minHeight={340}
                            />
                        </div>
                    </div>

                    <aside className="flex flex-col gap-4 lg:w-72 shrink-0">
                        {!isNewTask && (
                            <div className="flex items-center gap-3 p-3 rounded-lg bg-[#7c6cd4]/10">
                                <i className="pi pi-clock text-[#7c6cd4]" />
                                <div className="flex flex-col">
                                    <span className="text-sm font-semibold text-[#7c6cd4]">{editingTask.totalFocusedTime} {t("tasks.focused")}</span>
                                    <span className="text-[11px] text-[#6b6b75]">{t("tasks.focusedTotalLabel")}</span>
                                </div>
                            </div>
                        )}
                        <div className="flex flex-col gap-1.5">
                            <label htmlFor="kanban-edit-date" className="text-xs text-[#6b6b75] font-medium">{t("tasks.dateLabel")}</label>
                            <div className="flex items-center gap-2">
                                <input
                                    id="kanban-edit-date"
                                    type="date"
                                    value={editingTask.date ?? ''}
                                    onChange={(e) => setEditingTask({ ...editingTask, date: e.target.value || null })}
                                    className="flex-1 min-w-0 h-10 px-3 rounded-md bg-[#f4f4f7] border border-[#ededf2] text-sm text-[#1d1d22] outline-none focus:border-[#7c6cd4]"
                                />
                                {editingTask.date && (
                                    <button
                                        type="button"
                                        onClick={() => setEditingTask({ ...editingTask, date: null })}
                                        title={t("tasks.clearDate")}
                                        className="w-10 h-10 shrink-0 rounded-md border border-[#ededf2] bg-[#f4f4f7] text-[#9494a0] hover:text-red-500"
                                    >
                                        <i className="pi pi-times text-xs" />
                                    </button>
                                )}
                            </div>
                        </div>
                        {collectionOptions.length > 0 && (
                            <div className="flex flex-col gap-1.5">
                                <label className="text-xs text-[#6b6b75] font-medium">{t("tasks.collectionLabel")}</label>
                                <Dropdown
                                    value={editingTask.collectionId}
                                    options={collectionOptions}
                                    onChange={(e) => setEditingTask({ ...editingTask, collectionId: e.value })}
                                    itemTemplate={collectionItemTemplate}
                                    valueTemplate={(option: CollectionOption | null) =>
                                        option ? collectionItemTemplate(option) : <span className="text-[#9494a0]">{t("tasks.collectionLabel")}</span>
                                    }
                                    className="bg-[#f4f4f7] border-[#ededf2]"
                                />
                            </div>
                        )}
                        <RepeatSelector
                            value={editingTask.repeat}
                            days={editingTask.repeatDays}
                            onChange={(repeat, repeatDays) => setEditingTask({ ...editingTask, repeat, repeatDays })}
                        />
                        <div className="flex flex-col gap-1 p-3 rounded-lg border border-[#ededf2] bg-[#f4f4f7]">
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    inputId="kanban-edit-weekly-reset-toggle"
                                    checked={editingTask.resetWeekly}
                                    onChange={(e) => setEditingTask({ ...editingTask, resetWeekly: e.checked ?? false })}
                                    className="daily-checkbox"
                                />
                                <label htmlFor="kanban-edit-weekly-reset-toggle" className="text-xs text-[#46464f] font-medium cursor-pointer select-none">
                                    {t("tasks.resetWeeklyToggle")}
                                </label>
                            </div>
                            <span className="text-[11px] text-[#7a7a84] pl-8">{t("tasks.resetWeeklyHint")}</span>
                        </div>
                        <div className="flex flex-col gap-3 p-3 rounded-lg border border-[#ededf2] bg-[#f4f4f7]">
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    inputId="kanban-edit-numeric-toggle"
                                    checked={editingTask.isNumeric}
                                    onChange={(e) => setEditingTask({ ...editingTask, isNumeric: e.checked ?? false })}
                                    className="daily-checkbox"
                                />
                                <label htmlFor="kanban-edit-numeric-toggle" className="text-xs text-[#9494a0] font-medium cursor-pointer select-none">
                                    {t("tasks.numericToggle")}
                                </label>
                            </div>
                            {editingTask.isNumeric && (
                                <div className="flex items-center gap-4 flex-wrap">
                                    <div className="flex items-center gap-2">
                                        <label className="text-xs text-[#6b6b75]">{t("tasks.targetCount")}</label>
                                        <InputNumber
                                            value={editingTask.targetCount}
                                            onValueChange={(e) => setEditingTask({ ...editingTask, targetCount: e.value ?? null })}
                                            min={0}
                                            inputClassName="w-16 bg-[#ffffff] border-[#ededf2] text-[#1d1d22] text-xs"
                                        />
                                    </div>
                                    {!isNewTask && (
                                        <div className="flex items-center gap-2">
                                            <label className="text-xs text-[#6b6b75]">{t("tasks.remaining")}</label>
                                            <InputNumber
                                                value={editingTask.remainingCount}
                                                onValueChange={(e) => setEditingTask({ ...editingTask, remainingCount: e.value ?? null })}
                                                min={0}
                                                inputClassName="w-16 bg-[#ffffff] border-[#ededf2] text-[#1d1d22] text-xs"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <Button
                            label={isNewTask ? t("tasks.createTask") : t("tasks.saveChanges")}
                            icon="pi pi-check"
                            onClick={onSaveEdit}
                            loading={submitting}
                            disabled={submitting || !editingTask.title.trim()}
                            className="btn-primary py-2.5 lg:mt-auto"
                        />
                        {onDelete && !isNewTask && (
                            <button
                                type="button"
                                onClick={onDelete}
                                className="flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium text-[#c25555] hover:bg-[#fdf1f1]"
                            >
                                <i className="pi pi-trash text-xs" />
                                {t("tasks.deleteTask")}
                            </button>
                        )}
                    </aside>
                </div>
            )}
        </Dialog>
    );
};

export default EditTaskDialog;
