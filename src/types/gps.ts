export interface GpsGoal {
    id: string;
    text: string;
}

export interface GpsMajorMove {
    id: string;
    title: string;
    isDone: boolean;
    isNumeric: boolean;
    targetCount: number | null;
    remainingCount: number | null;
}

export interface GpsMajorMoveUpdate {
    title?: string;
    isDone?: boolean;
    isNumeric?: boolean;
    targetCount?: number | null;
    remainingCount?: number | null;
    remainingChange?: number;
}

const toCountOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const toPositiveTarget = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

export const normalizeMajorMove = (raw: Record<string, unknown>): GpsMajorMove => {
    const isNumeric = raw.isNumeric === true;
    const targetCount = isNumeric ? toCountOrNull(raw.targetCount) : null;
    const remainingCount = isNumeric ? toCountOrNull(raw.remainingCount) ?? targetCount : null;
    return {
        id: String(raw.id ?? ''),
        title: String(raw.title ?? ''),
        isDone: raw.isDone === true || (isNumeric && remainingCount !== null && remainingCount <= 0),
        isNumeric,
        targetCount,
        remainingCount,
    };
};

export const applyMajorMoveUpdate = (move: GpsMajorMove, updates: GpsMajorMoveUpdate): GpsMajorMove => {
    const title = updates.title?.trim() || move.title;
    const isNumeric = updates.isNumeric ?? move.isNumeric;
    if (!isNumeric) {
        return { ...move, title, isNumeric: false, targetCount: null, remainingCount: null, isDone: updates.isDone ?? move.isDone };
    }
    const targetCount = toPositiveTarget(updates.targetCount !== undefined ? updates.targetCount : move.targetCount) ?? 1;
    const startsFresh = updates.targetCount !== undefined || !move.isNumeric;
    const previousRemaining = startsFresh ? targetCount : move.remainingCount ?? targetCount;
    let remainingCount = updates.remainingCount ?? previousRemaining;
    if (updates.remainingChange !== undefined) remainingCount = previousRemaining + updates.remainingChange;
    if (updates.isDone === true) remainingCount = 0;
    if (updates.isDone === false && remainingCount <= 0) remainingCount = targetCount;
    const clampedRemaining = Math.min(targetCount, Math.max(0, remainingCount));
    return { ...move, title, isNumeric: true, targetCount, remainingCount: clampedRemaining, isDone: clampedRemaining <= 0 };
};

export const createMajorMove = (id: string, input: GpsMajorMoveInput): GpsMajorMove => {
    const isNumeric = input.isNumeric === true;
    const targetCount = isNumeric ? toPositiveTarget(input.targetCount) ?? 1 : null;
    return { id, title: input.title.trim(), isDone: false, isNumeric, targetCount, remainingCount: targetCount };
};

export interface GpsFailureScenario {
    id: string;
    scenario: string;
    prevention: string;
}

export interface GpsReminder {
    id: string;
    day: string;
    time: string;
    label: string;
}

export interface GpsSystem {
    tracking: string;
    reminders: GpsReminder[];
    accountability: string;
}

export type GpsStatus = "active" | "completed" | "archived";

export interface GpsDto {
    id: string;
    userId: string;
    title: string;
    status: GpsStatus;
    goals: GpsGoal[];
    antiGoals: string[];
    majorMoves: GpsMajorMove[];
    crystalBall: GpsFailureScenario[];
    system: GpsSystem;
    createdAt: string;
    updatedAt: string;
}

export interface GpsMajorMoveInput {
    title: string;
    isNumeric: boolean;
    targetCount: number | null;
}

export interface GpsCreateInput {
    title: string;
    goals: GpsGoal[];
    antiGoals: string[];
    majorMoves: GpsMajorMoveInput[];
    crystalBall: GpsFailureScenario[];
    system: GpsSystem;
}

export interface GpsUpdateInput {
    title?: string;
    status?: GpsStatus;
    goals?: GpsGoal[];
    antiGoals?: string[];
    crystalBall?: GpsFailureScenario[];
    system?: GpsSystem;
}
