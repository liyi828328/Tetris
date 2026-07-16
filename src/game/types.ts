export type CellSource = 'scaffold' | 'piece';
export type CellMaterial = 'jade' | 'gold' | 'cinnabar';
export type PieceKind = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';
export type Rotation = 0 | 1 | 2 | 3;

export interface Cell {
  source: CellSource;
  material: CellMaterial;
}

export interface Point {
  column: number;
  row: number;
}

export interface ActivePiece {
  kind: PieceKind;
  rotation: Rotation;
  column: number;
  row: number;
  material: CellMaterial;
}

export type GameAction =
  | 'moveLeft'
  | 'moveRight'
  | 'rotateClockwise'
  | 'rotateCounterClockwise'
  | 'hardDrop'
  | 'togglePause';

export type GamePhase = 'playing' | 'paused' | 'gameOver';

export type GameEvent =
  | { type: 'pieceLocked' }
  | { type: 'ringsCleared'; rows: readonly number[] }
  | { type: 'scaffoldInjected'; index: number }
  | { type: 'levelChanged'; level: number }
  | { type: 'gameOver' };

export interface GameSnapshot {
  rows: readonly (readonly (Cell | null)[])[];
  active: ActivePiece | null;
  next: PieceKind;
  score: number;
  level: number;
  combo: number;
  totalCleared: number;
  angularSpeed: number;
  phase: GamePhase;
}
