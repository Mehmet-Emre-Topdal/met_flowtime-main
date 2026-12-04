export interface FlowtimeInterval {
    min: number;
    max: number;
    break: number;
}

export interface BoardColumn {
    id: string;
    title: string;
    color: string;
}

export interface UserConfig {
    intervals: FlowtimeInterval[];
    showGpsCounter: boolean;
}

export const MIN_BOARD_COLUMNS = 2;
export const MAX_BOARD_COLUMNS = 6;

export const BOARD_COLUMN_COLORS = ['#bcbcc6', '#d9a24e', '#7c6cd4', '#4a8fd9', '#d96a8a', '#3f9d77'];

export const DEFAULT_BOARD_COLUMNS: BoardColumn[] = [
    { id: 'todo', title: '', color: '#bcbcc6' },
    { id: 'inprogress', title: '', color: '#d9a24e' },
    { id: 'done', title: '', color: '#3f9d77' },
];

export const NOTIFICATION_SOUND_URL = 'https://assets.mixkit.co/active_storage/sfx/2218/2218-preview.mp3';

export const DEFAULT_CONFIG: UserConfig = {
    intervals: [
        { min: 0, max: 25, break: 5 },
        { min: 25, max: 50, break: 10 },
        { min: 50, max: 90, break: 15 },
        { min: 90, max: 999, break: 20 }
    ],
    showGpsCounter: true
};
