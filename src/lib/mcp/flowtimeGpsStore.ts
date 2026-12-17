import { randomUUID } from 'crypto';
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { FlowtimeToolError } from '@/lib/mcp/flowtimeTaskStore';
import {
    applyMajorMoveUpdate,
    createMajorMove,
    normalizeMajorMove,
    type GpsFailureScenario,
    type GpsGoal,
    type GpsMajorMove,
    type GpsMajorMoveUpdate,
    type GpsStatus,
    type GpsSystem,
} from '@/types/gps';

const MAX_MAJOR_MOVES = 5;

export interface FlowtimeGpsStep {
    id: string;
    number: number;
    title: string;
    isDone: boolean;
    targetCount: number | null;
    remainingCount: number | null;
}

export interface FlowtimeGps {
    id: string;
    title: string;
    status: GpsStatus;
    goals: string[];
    antiGoals: string[];
    steps: FlowtimeGpsStep[];
    doneStepCount: number;
    obstacles: { scenario: string; prevention: string }[];
    tracking: string;
    accountability: string;
}

export interface GpsStepInput {
    title: string;
    targetCount: number | null;
}

export interface GpsCreateFields {
    title: string;
    goals: string[];
    antiGoals: string[];
    steps: GpsStepInput[];
    obstacles: { scenario: string; prevention: string }[];
    tracking: string;
    accountability: string;
}

export interface GpsUpdateFields {
    title?: string;
    status?: GpsStatus;
    goals?: string[];
    antiGoals?: string[];
    obstacles?: { scenario: string; prevention: string }[];
    tracking?: string;
    accountability?: string;
}

export interface GpsStepUpdateFields {
    title?: string;
    done?: boolean;
    targetCount?: number | null;
    change?: number;
}

const normalizeName = (name: string) => name.trim().toLocaleLowerCase('tr');

const readMoves = (data: DocumentData): GpsMajorMove[] =>
    Array.isArray(data.majorMoves) ? data.majorMoves.map(normalizeMajorMove) : [];

const readSystem = (data: DocumentData): GpsSystem => ({
    tracking: typeof data.system?.tracking === 'string' ? data.system.tracking : '',
    reminders: Array.isArray(data.system?.reminders) ? data.system.reminders : [],
    accountability: typeof data.system?.accountability === 'string' ? data.system.accountability : '',
});

const toGps = (id: string, data: DocumentData): FlowtimeGps => {
    const moves = readMoves(data);
    const system = readSystem(data);
    return {
        id,
        title: data.title ?? '',
        status: data.status ?? 'active',
        goals: Array.isArray(data.goals) ? data.goals.map((goal: GpsGoal) => goal.text) : [],
        antiGoals: Array.isArray(data.antiGoals) ? data.antiGoals : [],
        steps: moves.map((move, index) => ({
            id: move.id,
            number: index + 1,
            title: move.title,
            isDone: move.isDone,
            targetCount: move.targetCount,
            remainingCount: move.remainingCount,
        })),
        doneStepCount: moves.filter((move) => move.isDone).length,
        obstacles: Array.isArray(data.crystalBall)
            ? data.crystalBall.map((scenario: GpsFailureScenario) => ({ scenario: scenario.scenario, prevention: scenario.prevention }))
            : [],
        tracking: system.tracking,
        accountability: system.accountability,
    };
};

const toGoals = (goals: string[]): GpsGoal[] => goals.map((text) => text.trim()).filter(Boolean).map((text) => ({ id: randomUUID(), text }));

const toFailureScenarios = (obstacles: { scenario: string; prevention: string }[]): GpsFailureScenario[] =>
    obstacles
        .map((obstacle) => ({ scenario: obstacle.scenario.trim(), prevention: obstacle.prevention.trim() }))
        .filter((obstacle) => obstacle.scenario || obstacle.prevention)
        .map((obstacle) => ({ id: randomUUID(), ...obstacle }));

export async function listGps(userId: string): Promise<FlowtimeGps[]> {
    const snapshot = await adminDb.collection('gps').where('userId', '==', userId).get();
    return snapshot.docs
        .sort((first, second) => (second.data().createdAt?.toMillis?.() ?? 0) - (first.data().createdAt?.toMillis?.() ?? 0))
        .map((doc) => toGps(doc.id, doc.data()));
}

export async function resolveGpsId(userId: string, gpsTitleOrId: string): Promise<string> {
    const gpsList = await listGps(userId);
    const wanted = normalizeName(gpsTitleOrId);
    const idMatch = gpsList.find((gps) => gps.id === gpsTitleOrId);
    if (idMatch) return idMatch.id;
    const exactMatches = gpsList.filter((gps) => normalizeName(gps.title) === wanted);
    if (exactMatches.length === 1) return exactMatches[0].id;
    if (exactMatches.length > 1) {
        const choices = exactMatches.map((gps) => `${gps.id} (${gps.status})`).join(', ');
        throw new FlowtimeToolError(`"${gpsTitleOrId}" adında birden çok GPS var; id ile belirtin: ${choices}`);
    }
    const partialMatches = gpsList.filter((gps) => normalizeName(gps.title).includes(wanted));
    if (partialMatches.length === 1) return partialMatches[0].id;
    const available = gpsList.map((gps) => gps.title).join(', ') || 'hiç GPS yok';
    throw new FlowtimeToolError(`"${gpsTitleOrId}" ile eşleşen tek bir GPS bulunamadı. Mevcut GPS'ler: ${available}`);
}

async function readGpsForResponse(gpsId: string) {
    const snapshot = await adminDb.collection('gps').doc(gpsId).get();
    return toGps(gpsId, snapshot.data() ?? {});
}

export async function createGps(userId: string, fields: GpsCreateFields): Promise<FlowtimeGps> {
    const gpsRef = adminDb.collection('gps').doc();
    await gpsRef.set({
        userId,
        title: fields.title.trim(),
        status: 'active',
        goals: toGoals(fields.goals),
        antiGoals: fields.antiGoals.map((antiGoal) => antiGoal.trim()).filter(Boolean),
        majorMoves: fields.steps.map((step) =>
            createMajorMove(randomUUID(), { title: step.title, isNumeric: step.targetCount !== null, targetCount: step.targetCount })),
        crystalBall: toFailureScenarios(fields.obstacles),
        system: { tracking: fields.tracking.trim(), reminders: [], accountability: fields.accountability.trim() },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    });
    return readGpsForResponse(gpsRef.id);
}

export async function updateGps(userId: string, gpsId: string, fields: GpsUpdateFields): Promise<FlowtimeGps> {
    const gpsRef = adminDb.collection('gps').doc(gpsId);
    const snapshot = await gpsRef.get();
    const data = snapshot.data();
    if (!snapshot.exists || !data || data.userId !== userId) throw new FlowtimeToolError('GPS bulunamadı.');

    const updates: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (fields.title !== undefined) updates.title = fields.title.trim();
    if (fields.status !== undefined) updates.status = fields.status;
    if (fields.goals !== undefined) updates.goals = toGoals(fields.goals);
    if (fields.antiGoals !== undefined) updates.antiGoals = fields.antiGoals.map((antiGoal) => antiGoal.trim()).filter(Boolean);
    if (fields.obstacles !== undefined) updates.crystalBall = toFailureScenarios(fields.obstacles);
    if (fields.tracking !== undefined || fields.accountability !== undefined) {
        const system = readSystem(data);
        updates.system = {
            ...system,
            tracking: fields.tracking?.trim() ?? system.tracking,
            accountability: fields.accountability?.trim() ?? system.accountability,
        };
    }

    await gpsRef.update(updates);
    return readGpsForResponse(gpsId);
}

export interface GpsStepUpdateResult {
    gps: FlowtimeGps;
    note?: string;
}

async function changeGpsSteps(userId: string, gpsId: string, change: (moves: GpsMajorMove[]) => GpsMajorMove[]) {
    const gpsRef = adminDb.collection('gps').doc(gpsId);
    await adminDb.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(gpsRef);
        const data = snapshot.data();
        if (!snapshot.exists || !data || data.userId !== userId) throw new FlowtimeToolError('GPS bulunamadı.');
        transaction.update(gpsRef, { majorMoves: change(readMoves(data)), updatedAt: FieldValue.serverTimestamp() });
    });
    return readGpsForResponse(gpsId);
}

export async function addGpsStep(userId: string, gpsId: string, step: GpsStepInput): Promise<FlowtimeGps> {
    return changeGpsSteps(userId, gpsId, (moves) => {
        if (moves.length >= MAX_MAJOR_MOVES) throw new FlowtimeToolError(`Bir GPS'te en fazla ${MAX_MAJOR_MOVES} adım olabilir.`);
        return [...moves, createMajorMove(randomUUID(), { title: step.title, isNumeric: step.targetCount !== null, targetCount: step.targetCount })];
    });
}

const findStepIndex = (moves: GpsMajorMove[], stepRef: string) => {
    const byId = moves.findIndex((move) => move.id === stepRef);
    if (byId >= 0) return byId;
    const wanted = normalizeName(stepRef);
    const exact = moves.findIndex((move) => normalizeName(move.title) === wanted);
    if (exact >= 0) return exact;
    const stepNumber = Number(stepRef);
    if (Number.isInteger(stepNumber) && stepNumber >= 1 && stepNumber <= moves.length) return stepNumber - 1;
    const partial = moves.map((move, index) => ({ move, index })).filter(({ move }) => normalizeName(move.title).includes(wanted));
    if (partial.length === 1) return partial[0].index;
    throw new FlowtimeToolError(`"${stepRef}" ile eşleşen tek bir adım yok. Adımlar: ${moves.map((move, index) => `${index + 1}. ${move.title}`).join(', ')}`);
};

const toMajorMoveUpdate = (move: GpsMajorMove, fields: GpsStepUpdateFields): GpsMajorMoveUpdate => {
    const update: GpsMajorMoveUpdate = {};
    if (fields.title !== undefined) update.title = fields.title;
    if (fields.targetCount !== undefined) {
        update.isNumeric = fields.targetCount !== null;
        update.targetCount = fields.targetCount;
    }
    if (fields.change !== undefined) {
        if (!move.isNumeric && fields.targetCount === undefined) {
            throw new FlowtimeToolError('Bu adımın sayacı yok. Sayaç eklemek için targetCount verin.');
        }
        update.remainingChange = fields.change;
    }
    if (fields.done !== undefined) update.isDone = fields.done;
    return update;
};

const clampNote = (previous: GpsMajorMove, updated: GpsMajorMove, change: number | undefined) => {
    if (change === undefined || updated.targetCount === null || updated.remainingCount === null) return undefined;
    const startingRemaining = previous.isNumeric && previous.targetCount === updated.targetCount ? previous.remainingCount ?? updated.targetCount : updated.targetCount;
    const requested = startingRemaining + change;
    if (requested < 0) {
        return `Kalan sayı 0'ın altına inemez. Kalan ${startingRemaining} idi, ${Math.abs(change)} azaltma istendi; kalan 0 yapıldı ve adım tamamlandı.`;
    }
    if (requested > updated.targetCount) {
        return `Kalan sayı hedef adedi (${updated.targetCount}) geçemez; kalan ${updated.remainingCount} yapıldı. Daha fazlası için önce targetCount artırılmalı.`;
    }
    return undefined;
};

export async function updateGpsStep(userId: string, gpsId: string, stepRef: string, fields: GpsStepUpdateFields): Promise<GpsStepUpdateResult> {
    let note: string | undefined;
    const gps = await changeGpsSteps(userId, gpsId, (moves) => {
        const stepIndex = findStepIndex(moves, stepRef);
        return moves.map((move, index) => {
            if (index !== stepIndex) return move;
            const updated = applyMajorMoveUpdate(move, toMajorMoveUpdate(move, fields));
            note = clampNote(move, updated, fields.change);
            return updated;
        });
    });
    return note ? { gps, note } : { gps };
}
