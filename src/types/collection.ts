import type { BoardColumn } from './config';

export interface CollectionDto {
    id: string;
    userId: string;
    name: string;
    color: string;
    order: number;
    boardColumns: BoardColumn[] | null;
    hiddenFromAgenda: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CollectionCreateInput {
    name: string;
}

export interface CollectionUpdateInput {
    name?: string;
    color?: string;
    boardColumns?: BoardColumn[];
    hiddenFromAgenda?: boolean;
}

export const COLLECTION_PALETTE = ['#7c6cd4', '#3f9d8f', '#d99036', '#5b8def', '#c87a7a'];
