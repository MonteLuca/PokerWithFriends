export interface PlayerState {
  id: string;
  name: string;
  seatIndex: number;
  chips: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  isDealer: boolean;
  isSmallBlind: boolean;
  isBigBlind: boolean;
  isCurrentTurn: boolean;
  lastAction?: string;
}

export interface WinnerInfo {
  playerId: string;
  name: string;
  amount: number;
  description: string;
}

export interface WinnerSelectionState {
  required: boolean;
  contenders: Array<{
    id: string;
    name: string;
    chips: number;
    seatIndex: number;
  }>;
}

export interface TableState {
  status: 'waiting' | 'in-progress' | 'awaiting-winner' | 'showdown';
  phase: 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
  players: PlayerState[];
  pot: number;
  currentBet: number;
  minRaise: number;
  currentPlayerId: string | null;
  actionDeadline?: number;
  dealerSeat?: number | null;
  smallBlindSeat?: number | null;
  bigBlindSeat?: number | null;
  availableSeats: number[];
  winners?: WinnerInfo[];
  winnerSelection?: WinnerSelectionState | null;
  metadata: {
    maxPlayers: number;
    startingStack: number;
    smallBlind: number;
    bigBlind: number;
    actionTimeSeconds: number;
  };
}

export interface ServerMessage<TType extends string = string, TPayload = unknown> {
  type: TType;
  payload?: TPayload;
}

export interface JoinResponsePayload {
  player: PlayerState;
}

export type PlayerActionType = 'fold' | 'check' | 'call' | 'raise' | 'allIn';

export interface PlayerActionPayload {
  type: PlayerActionType;
  amount?: number;
}


