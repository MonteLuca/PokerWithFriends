/**
 * 🎲 MODELOS OFICIALES DEL ESTADO DEL JUEGO
 * 
 * Estos son los modelos completos y finales que representan el estado del juego.
 * Compatible con Angular (TypeScript) y Node.js.
 * 
 * @version 1.0.0
 * @lastUpdated 2024-12
 */

// ============================================================================
// TIPOS BÁSICOS
// ============================================================================

/**
 * Estado general del juego
 */
export type GameStatus = 
  | 'waiting'          // Esperando jugadores para iniciar
  | 'in-progress'      // Mano en curso
  | 'awaiting-winner'  // Esperando selección manual del ganador
  | 'showdown';        // Mostrando resultados de la mano

/**
 * Fase de la ronda actual
 */
export type GamePhase = 
  | 'waiting'   // Esperando nueva mano
  | 'preflop'   // Ronda pre-flop (después de ciegas)
  | 'flop'      // Ronda flop
  | 'turn'      // Ronda turn
  | 'river'     // Ronda river
  | 'showdown'; // Showdown (selección de ganador)

/**
 * Tipo de acción del jugador
 */
export type PlayerActionType = 'fold' | 'check' | 'call' | 'raise';

// ============================================================================
// ESTADO DEL JUGADOR
// ============================================================================

/**
 * Estado completo de un jugador
 * 
 * Este es el estado que se expone al frontend.
 * El backend mantiene campos adicionales (hasActed, connection) que no se envían.
 */
export interface PlayerState {
  /** UUID único del jugador */
  id: string;
  
  /** Nombre del jugador (máximo 32 caracteres) */
  name: string;
  
  /** Índice del asiento (0-3) */
  seatIndex: number;
  
  /** Fichas restantes del jugador */
  chips: number;
  
  /** Apuesta actual en esta ronda */
  bet: number;
  
  /** Si el jugador se retiró */
  folded: boolean;
  
  /** Si el jugador está all-in */
  allIn: boolean;
  
  /** Si es el dealer en esta mano */
  isDealer: boolean;
  
  /** Si es la ciega pequeña */
  isSmallBlind: boolean;
  
  /** Si es la ciega grande */
  isBigBlind: boolean;
  
  /** Si es su turno actual */
  isCurrentTurn: boolean;
  
  /** Última acción realizada (texto descriptivo) */
  lastAction?: string;
}

/**
 * Estado interno del jugador en el backend (no se expone)
 */
export interface InternalPlayerState extends PlayerState {
  /** Si ya actuó en esta ronda */
  hasActed: boolean;
  
  /** Conexión WebSocket del jugador */
  connection: unknown; // WebSocket en Node.js
}

// ============================================================================
// INFORMACIÓN DE GANADORES
// ============================================================================

/**
 * Información de un ganador
 */
export interface WinnerInfo {
  /** ID del jugador ganador */
  playerId: string;
  
  /** Nombre del jugador */
  name: string;
  
  /** Cantidad ganada */
  amount: number;
  
  /** Descripción del resultado (ej: "Escalera", "Todos se retiraron") */
  description: string;
}

/**
 * Estado de selección de ganadores
 */
export interface WinnerSelectionState {
  /** Si se requiere selección de ganador */
  required: boolean;
  
  /** Contendientes que pueden ganar */
  contenders: Array<{
    id: string;
    name: string;
    chips: number;
    seatIndex: number;
  }>;
}

// ============================================================================
// ESTADO DE LA MESA
// ============================================================================

/**
 * Estado completo de la mesa de poker
 * 
 * Este es el estado principal que se envía al frontend.
 * Se actualiza y se envía completo después de cada cambio.
 */
export interface TableState {
  /** Estado general del juego */
  status: GameStatus;
  
  /** Fase de la ronda actual */
  phase: GamePhase;
  
  /** Array de jugadores activos en la mesa */
  players: PlayerState[];
  
  /** Pozo total */
  pot: number;
  
  /** Apuesta máxima actual en esta ronda */
  currentBet: number;
  
  /** Subida mínima permitida */
  minRaise: number;
  
  /** ID del jugador cuyo turno es actualmente (null si no hay turno activo) */
  currentPlayerId: string | null;
  
  /** Timestamp de cuando vence el timer de acción (Date.now() + 30000) */
  actionDeadline?: number;
  
  /** Asiento del dealer (null si no hay dealer asignado) */
  dealerSeat?: number | null;
  
  /** Asiento de la ciega pequeña */
  smallBlindSeat?: number | null;
  
  /** Asiento de la ciega grande */
  bigBlindSeat?: number | null;
  
  /** Array de asientos disponibles (índices 0-3) */
  availableSeats: number[];
  
  /** Ganadores de la última mano (undefined si no hay ganadores aún) */
  winners?: WinnerInfo[];
  
  /** Estado de selección de ganador (null si no está en espera) */
  winnerSelection?: WinnerSelectionState | null;
  
  /** Metadatos del juego */
  metadata: GameMetadata;
}

/**
 * Metadatos del juego (configuración)
 */
export interface GameMetadata {
  /** Máximo de jugadores (4) */
  maxPlayers: number;
  
  /** Stack inicial por jugador (2000) */
  startingStack: number;
  
  /** Valor de la ciega pequeña (20) */
  smallBlind: number;
  
  /** Valor de la ciega grande (40) */
  bigBlind: number;
  
  /** Tiempo por acción en segundos (30) */
  actionTimeSeconds: number;
}

// ============================================================================
// MENSAJES WEBSOCKET
// ============================================================================

/**
 * Mensaje genérico del servidor
 */
export interface ServerMessage<TType extends string = string, TPayload = unknown> {
  type: TType;
  payload?: TPayload;
}

/**
 * Payload de respuesta al unirse
 */
export interface JoinResponsePayload {
  player: PlayerState;
}

/**
 * Payload de acción del jugador
 */
export interface PlayerActionPayload {
  type: PlayerActionType;
  amount?: number; // Requerido solo para 'raise'
}

/**
 * Payload de declaración de ganadores
 */
export interface DeclareWinnersPayload {
  winnerIds: string[];
  description?: string;
}

/**
 * Payload de error
 */
export interface ErrorPayload {
  message: string;
}

/**
 * Payload de bienvenida
 */
export interface WelcomePayload {
  message: string;
  state: TableState;
}

/**
 * Payload de confirmación
 */
export interface AckPayload {
  message: string;
}

// ============================================================================
// CONSTANTES DEL JUEGO
// ============================================================================

/**
 * Constantes de configuración del juego
 */
export const GAME_CONSTANTS = {
  /** Máximo de jugadores en la mesa */
  MAX_PLAYERS: 4,
  
  /** Mínimo de jugadores para iniciar una mano */
  MIN_PLAYERS_TO_START: 2,
  
  /** Stack inicial por jugador */
  STARTING_STACK: 2000,
  
  /** Valor de la ciega pequeña */
  SMALL_BLIND: 20,
  
  /** Valor de la ciega grande */
  BIG_BLIND: 40,
  
  /** Tiempo por acción en milisegundos */
  ACTION_TIME_MS: 30_000,
  
  /** Tiempo de delay antes de nueva mano después del showdown */
  SHOWDOWN_DELAY_MS: 8_000,
} as const;

// ============================================================================
// UTILIDADES DE TIPO
// ============================================================================

/**
 * Helper para crear un PlayerState
 */
export function createPlayerState(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: '',
    name: '',
    seatIndex: 0,
    chips: GAME_CONSTANTS.STARTING_STACK,
    bet: 0,
    folded: false,
    allIn: false,
    isDealer: false,
    isSmallBlind: false,
    isBigBlind: false,
    isCurrentTurn: false,
    ...overrides,
  };
}

/**
 * Helper para crear un TableState
 */
export function createTableState(overrides: Partial<TableState> = {}): TableState {
  return {
    status: 'waiting',
    phase: 'waiting',
    players: [],
    pot: 0,
    currentBet: 0,
    minRaise: GAME_CONSTANTS.BIG_BLIND,
    currentPlayerId: null,
    availableSeats: [0, 1, 2, 3],
    metadata: {
      maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
      startingStack: GAME_CONSTANTS.STARTING_STACK,
      smallBlind: GAME_CONSTANTS.SMALL_BLIND,
      bigBlind: GAME_CONSTANTS.BIG_BLIND,
      actionTimeSeconds: GAME_CONSTANTS.ACTION_TIME_MS / 1000,
    },
    ...overrides,
  };
}

