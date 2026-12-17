import type { GpsMajorMoveInput, GpsMajorMoveUpdate } from '@/types/gps';

type RequestFields = Record<string, unknown>;

const isRequestFields = (value: unknown): value is RequestFields => typeof value === 'object' && value !== null && !Array.isArray(value);
const isPositiveInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;
const isNonNegativeInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

export function parseMajorMoveInput(raw: unknown): GpsMajorMoveInput | null {
    if (!isRequestFields(raw) || typeof raw.title !== 'string' || !raw.title.trim()) return null;
    if (raw.isNumeric !== undefined && typeof raw.isNumeric !== 'boolean') return null;
    const isNumeric = raw.isNumeric === true;
    return { title: raw.title.trim(), isNumeric, targetCount: isNumeric && isPositiveInteger(raw.targetCount) ? raw.targetCount : isNumeric ? 1 : null };
}

export function parseMajorMoveUpdate(raw: unknown): (GpsMajorMoveUpdate & { moveId: string }) | null {
    if (!isRequestFields(raw) || typeof raw.moveId !== 'string' || !raw.moveId) return null;
    const update: GpsMajorMoveUpdate & { moveId: string } = { moveId: raw.moveId };
    if (raw.title !== undefined) {
        if (typeof raw.title !== 'string' || !raw.title.trim()) return null;
        update.title = raw.title.trim();
    }
    if (raw.isDone !== undefined) {
        if (typeof raw.isDone !== 'boolean') return null;
        update.isDone = raw.isDone;
    }
    if (raw.isNumeric !== undefined) {
        if (typeof raw.isNumeric !== 'boolean') return null;
        update.isNumeric = raw.isNumeric;
    }
    if (raw.targetCount !== undefined) {
        if (raw.targetCount !== null && !isPositiveInteger(raw.targetCount)) return null;
        if (raw.targetCount === null && update.isNumeric !== false) return null;
        update.targetCount = raw.targetCount;
    }
    if (raw.remainingCount !== undefined) {
        if (raw.remainingCount !== null && !isNonNegativeInteger(raw.remainingCount)) return null;
        update.remainingCount = raw.remainingCount;
    }
    if (raw.remainingChange !== undefined) {
        if (typeof raw.remainingChange !== 'number' || !Number.isInteger(raw.remainingChange)) return null;
        update.remainingChange = raw.remainingChange;
    }
    return update;
}
