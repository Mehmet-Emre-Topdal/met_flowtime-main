import type { NextApiRequest, NextApiResponse } from 'next';
import { randomUUID } from 'crypto';
import { adminDb } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';
import { FieldValue } from 'firebase-admin/firestore';
import { applyMajorMoveUpdate, createMajorMove, normalizeMajorMove, type GpsMajorMove } from '@/types/gps';
import { parseMajorMoveInput, parseMajorMoveUpdate } from '@/lib/gpsMoveRequests';

const MAX_MAJOR_MOVES = 5;

type MovesChange = (moves: GpsMajorMove[]) => { moves: GpsMajorMove[] } | { status: number; error: string };

async function changeOwnedMoves(userId: string, gpsId: string, change: MovesChange) {
    const gpsRef = adminDb.collection('gps').doc(gpsId);
    return adminDb.runTransaction(async (transaction) => {
        const snap = await transaction.get(gpsRef);
        if (!snap.exists || snap.data()?.userId !== userId) return { status: 404, error: 'GPS not found' };
        const rawMoves: unknown = snap.data()?.majorMoves;
        const currentMoves: GpsMajorMove[] = Array.isArray(rawMoves) ? rawMoves.map(normalizeMajorMove) : [];
        const result = change(currentMoves);
        if ('error' in result) return result;
        transaction.update(gpsRef, { majorMoves: result.moves, updatedAt: FieldValue.serverTimestamp() });
        return result;
    });
}

async function handlePost(userId: string, gpsId: string, req: NextApiRequest, res: NextApiResponse) {
    const move = parseMajorMoveInput(req.body);
    if (!move) return res.status(400).json({ error: 'invalid major move' });

    const newMove = createMajorMove(randomUUID(), move);
    const result = await changeOwnedMoves(userId, gpsId, (moves) =>
        moves.length >= MAX_MAJOR_MOVES
            ? { status: 400, error: 'maximum of 5 major moves allowed' }
            : { moves: [...moves, newMove] });
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ success: true, move: newMove });
}

async function handlePut(userId: string, gpsId: string, req: NextApiRequest, res: NextApiResponse) {
    const parsed = parseMajorMoveUpdate(req.body);
    if (!parsed) return res.status(400).json({ error: 'invalid major move update' });
    const { moveId, ...updates } = parsed;

    const result = await changeOwnedMoves(userId, gpsId, (moves) =>
        moves.some((move) => move.id === moveId)
            ? { moves: moves.map((move) => (move.id === moveId ? applyMajorMoveUpdate(move, updates) : move)) }
            : { status: 404, error: 'Major move not found' });
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    return res.status(200).json({ success: true });
}

async function handleDelete(userId: string, gpsId: string, req: NextApiRequest, res: NextApiResponse) {
    const moveId = req.query.moveId;
    if (typeof moveId !== 'string') return res.status(400).json({ error: 'moveId is required' });

    const result = await changeOwnedMoves(userId, gpsId, (moves) =>
        moves.some((move) => move.id === moveId)
            ? { moves: moves.filter((move) => move.id !== moveId) }
            : { status: 404, error: 'Major move not found' });
    if ('error' in result) return res.status(result.status).json({ error: result.error });
    return res.status(200).json({ success: true });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
    const userId = await verifyToken(req, res);
    if (!userId) return;

    const gpsId = req.query.id as string;

    try {
        if (req.method === 'POST') return await handlePost(userId, gpsId, req, res);
        if (req.method === 'PUT') return await handlePut(userId, gpsId, req, res);
        if (req.method === 'DELETE') return await handleDelete(userId, gpsId, req, res);
        return res.status(405).json({ error: 'Method not allowed' });
    } catch (error) {
        console.error('[/api/gps/[id]/moves]', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}
