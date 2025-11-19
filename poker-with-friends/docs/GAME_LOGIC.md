# 🎲 Lógica del Juego - Poker With Friends

## 📋 Índice

1. [Modelos de Estado](#modelos-de-estado)
2. [Validaciones](#validaciones)
3. [Funciones Puras](#funciones-puras)
4. [Eventos WebSocket](#eventos-websocket)
5. [Flujo Completo de una Mano](#flujo-completo-de-una-mano)
6. [Lógica de Turnos](#lógica-de-turnos)
7. [Sistema de Pozo](#sistema-de-pozo)

---

## 🔷 Modelos de Estado

### PlayerState (Estado del Jugador)

```typescript
interface PlayerState {
  id: string;                    // UUID único del jugador
  name: string;                  // Nombre del jugador (máx 32 caracteres)
  seatIndex: number;             // Asiento (0-3)
  chips: number;                 // Fichas restantes
  bet: number;                   // Apuesta actual en esta ronda
  folded: boolean;               // Si se retiró
  allIn: boolean;                // Si está all-in
  isDealer: boolean;             // Si es el dealer
  isSmallBlind: boolean;         // Si es ciega pequeña
  isBigBlind: boolean;           // Si es ciega grande
  isCurrentTurn: boolean;        // Si es su turno actual
  lastAction?: string;           // Última acción realizada (texto descriptivo)
}
```

**Campos del Backend (no expuestos al frontend):**
- `hasActed: boolean` - Si ya actuó en esta ronda
- `connection: WebSocket` - Conexión WebSocket del jugador

---

### TableState (Estado de la Mesa)

```typescript
interface TableState {
  status: GameStatus;            // Estado general del juego
  phase: GamePhase;              // Fase de la ronda actual
  players: PlayerState[];        // Array de jugadores activos
  pot: number;                   // Pozo total
  currentBet: number;            // Apuesta máxima actual
  minRaise: number;              // Subida mínima permitida
  currentPlayerId: string | null;// ID del jugador cuyo turno es
  actionDeadline?: number;       // Timestamp de cuando vence el timer (Date.now() + 30000)
  
  // Posiciones especiales
  dealerSeat?: number | null;    // Asiento del dealer
  smallBlindSeat?: number | null;// Asiento de ciega pequeña
  bigBlindSeat?: number | null;  // Asiento de ciega grande
  
  // Información adicional
  availableSeats: number[];      // Asientos disponibles (0-3)
  winners?: WinnerInfo[];        // Ganadores de la última mano
  winnerSelection?: WinnerSelectionState | null; // Estado de selección de ganador
  
  // Metadatos
  metadata: {
    maxPlayers: number;          // Máximo de jugadores (4)
    startingStack: number;       // Stack inicial (2000)
    smallBlind: number;          // Ciega pequeña (20)
    bigBlind: number;            // Ciega grande (40)
    actionTimeSeconds: number;   // Tiempo por acción (30)
  };
}
```

**Tipos auxiliares:**
```typescript
type GameStatus = 'waiting' | 'in-progress' | 'awaiting-winner' | 'showdown';
type GamePhase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
```

---

### WinnerInfo

```typescript
interface WinnerInfo {
  playerId: string;
  name: string;
  amount: number;                // Cantidad ganada
  description: string;           // Descripción del resultado (ej: "Escalera", "Todos se retiraron")
}
```

### WinnerSelectionState

```typescript
interface WinnerSelectionState {
  required: boolean;
  contenders: Array<{
    id: string;
    name: string;
    chips: number;
    seatIndex: number;
  }>;
}
```

---

## ✅ Validaciones

### Validaciones de Acciones

| Acción | Validación | Error |
|--------|-----------|-------|
| **Cualquier acción** | El juego debe estar `in-progress` | "El juego no está en curso" |
| **Cualquier acción** | El jugador debe ser el jugador actual | "No es tu turno" |
| **Cualquier acción** | El jugador NO debe estar `folded` | "Ya te retiraste" |
| **Cualquier acción** | El jugador NO debe estar `allIn` | "Ya estás all-in" |
| **check** | `currentBet === player.bet` | "No puedes pasar, hay una apuesta vigente" |
| **call** | `currentBet > player.bet` | "No puedes pagar, ya estás igualado" |
| **call** | `player.chips > 0` | "No tienes fichas para pagar" |
| **raise** | `amount >= currentBet + minRaise` | "La subida mínima es hasta $X" |
| **raise** | `amount <= maxBetForPlayer(player)` | "No puedes apostar más que el límite" |
| **raise** | `player.chips > 0` | "No tienes fichas para subir" |
| **fold** | Siempre permitido | - |

### Validaciones de Estado

| Validación | Condición | Error |
|-----------|-----------|-------|
| **startHand** | Debe haber al menos 2 jugadores con fichas | - |
| **startHand** | `phase === 'waiting'` | "Ya hay una mano en curso" |
| **placeBlind** | Jugador debe existir y tener fichas | - |
| **declareWinners** | `status === 'awaiting-winner'` | "No se está esperando selección de ganador" |
| **declareWinners** | `winnerIds.length > 0` | "Debes elegir al menos un jugador" |
| **declareWinners** | Todos los IDs deben ser contendientes válidos | "Alguno de los jugadores seleccionados no participa" |

---

## 🔧 Funciones Puras

### Funciones de Apuestas

#### `placeSmallBlind(player: Player, amount: number): BetResult`
```typescript
interface BetResult {
  success: boolean;
  newChips: number;
  newBet: number;
  potContribution: number;
  isAllIn: boolean;
}

function placeSmallBlind(player: Player, amount: number): BetResult {
  const blindAmount = Math.min(amount, player.chips);
  const newChips = player.chips - blindAmount;
  const isAllIn = newChips === 0;
  
  return {
    success: true,
    newChips,
    newBet: player.bet + blindAmount,
    potContribution: blindAmount,
    isAllIn
  };
}
```

#### `placeBigBlind(player: Player, amount: number): BetResult`
- Idéntica a `placeSmallBlind`, solo cambia el `amount`.

#### `bet(player: Player, amount: number, currentBet: number): BetResult`
- Permite apostar una cantidad específica.
- Valida que `amount >= currentBet + minRaise`.

#### `call(player: Player, currentBet: number): BetResult`
```typescript
function call(player: Player, currentBet: number): BetResult {
  const toCall = currentBet - player.bet;
  if (toCall <= 0) {
    return { success: false, error: "Ya estás igualado" };
  }
  
  const contribution = Math.min(toCall, player.chips);
  const newChips = player.chips - contribution;
  const newBet = player.bet + contribution;
  const isAllIn = newChips === 0 || newBet < currentBet;
  
  return {
    success: true,
    newChips,
    newBet,
    potContribution: contribution,
    isAllIn
  };
}
```

#### `check(player: Player, currentBet: number): ValidationResult`
```typescript
function check(player: Player, currentBet: number): ValidationResult {
  if (player.bet !== currentBet) {
    return { success: false, error: "No puedes pasar, hay una apuesta vigente" };
  }
  return { success: true };
}
```

#### `raise(player: Player, targetAmount: number, currentBet: number, minRaise: number, maxBet: number): BetResult`
```typescript
function raise(player: Player, targetAmount: number, currentBet: number, minRaise: number, maxBet: number): BetResult {
  if (targetAmount < currentBet + minRaise) {
    return { success: false, error: `La subida mínima es hasta $${currentBet + minRaise}` };
  }
  
  if (targetAmount > maxBet) {
    return { success: false, error: `No puedes apostar más que $${maxBet}` };
  }
  
  const raiseAmount = targetAmount - player.bet;
  const contribution = Math.min(raiseAmount, player.chips);
  const newChips = player.chips - contribution;
  const newBet = player.bet + contribution;
  const isAllIn = newChips === 0;
  
  return {
    success: true,
    newChips,
    newBet,
    potContribution: contribution,
    isAllIn,
    newMinRaise: Math.max(raiseAmount, BIG_BLIND)
  };
}
```

#### `fold(): ValidationResult`
- Siempre exitoso, marca `folded: true`.

#### `allIn(player: Player, currentBet: number): BetResult`
- Equivale a `call` o `raise` según corresponda, con `contribution = player.chips`.

---

### Funciones de Flow

#### `startHand(players: Player[], currentDealerSeat: number | null): HandState`
```typescript
interface HandState {
  phase: 'preflop';
  dealerSeat: number;
  smallBlindSeat: number;
  bigBlindSeat: number;
  currentBet: number;
  minRaise: number;
  pot: number;
  firstActionSeat: number;
}

function startHand(players: Player[], currentDealerSeat: number | null): HandState {
  const activePlayers = players.filter(p => p && p.chips > 0);
  const occupiedSeats = activePlayers.map(p => p.seatIndex);
  
  // Determinar nuevo dealer
  let dealerSeat: number;
  if (currentDealerSeat === null || !players.find(p => p?.seatIndex === currentDealerSeat)) {
    dealerSeat = occupiedSeats[0];
  } else {
    const currentIndex = occupiedSeats.indexOf(currentDealerSeat);
    const nextIndex = (currentIndex + 1) % occupiedSeats.length;
    dealerSeat = occupiedSeats[nextIndex];
  }
  
  // Determinar ciegas
  const smallBlindSeat = nextActiveSeat(dealerSeat, players, 1);
  const bigBlindSeat = nextActiveSeat(smallBlindSeat, players, 1);
  const firstActionSeat = nextActiveSeat(bigBlindSeat, players, 1);
  
  return {
    phase: 'preflop',
    dealerSeat,
    smallBlindSeat,
    bigBlindSeat,
    currentBet: BIG_BLIND,
    minRaise: BIG_BLIND,
    pot: 0,
    firstActionSeat
  };
}
```

#### `startRound(phase: GamePhase, dealerSeat: number, players: Player[]): RoundState`
```typescript
interface RoundState {
  phase: GamePhase;
  currentBet: number;
  minRaise: number;
  firstActionSeat: number;
}

function startRound(phase: GamePhase, dealerSeat: number, players: Player[]): RoundState {
  return {
    phase,
    currentBet: 0,
    minRaise: BIG_BLIND,
    firstActionSeat: nextActiveSeat(dealerSeat, players, 1)
  };
}
```

#### `advanceRound(currentPhase: GamePhase): GamePhase`
```typescript
function advanceRound(currentPhase: GamePhase): GamePhase {
  switch (currentPhase) {
    case 'preflop': return 'flop';
    case 'flop': return 'turn';
    case 'turn': return 'river';
    case 'river': return 'showdown';
    default: return currentPhase;
  }
}
```

#### `resetBets(players: Player[]): Player[]`
- Resetea `bet: 0` y `hasActed: false` para todos los jugadores activos.
- Mantiene `lastAction` solo si es "Ciega pequeña" o "Ciega grande".

---

### Funciones de Turnos

#### `nextActiveSeat(fromSeat: number, players: Player[], skipFolded: boolean = true): number`
```typescript
function nextActiveSeat(fromSeat: number, players: Player[], skipFolded: boolean = true): number {
  let seat = fromSeat;
  do {
    seat = (seat + 1) % MAX_PLAYERS;
    const candidate = players[seat];
    if (candidate && candidate.chips > 0) {
      if (!skipFolded || !candidate.folded) {
        return seat;
      }
    }
  } while (seat !== fromSeat);
  return seat;
}
```

#### `playersThatMustAct(players: Player[], currentBet: number): Player[]`
```typescript
function playersThatMustAct(players: Player[], currentBet: number): Player[] {
  return players.filter(p => 
    p && 
    !p.folded && 
    !p.allIn && 
    (p.bet !== currentBet || !p.hasActed)
  );
}
```

#### `isRoundComplete(players: Player[], currentBet: number): boolean`
```typescript
function isRoundComplete(players: Player[], currentBet: number): boolean {
  const activePlayers = players.filter(p => p && !p.folded);
  if (activePlayers.length <= 1) {
    return true; // Solo queda un jugador
  }
  
  const mustAct = playersThatMustAct(players, currentBet);
  return mustAct.length === 0; // Todos igualaron o están all-in
}
```

---

### Funciones de Pozo

#### `calculateMaxBet(player: Player, opponents: Player[]): number`
```typescript
function calculateMaxBet(player: Player, opponents: Player[]): number {
  if (opponents.length === 0) {
    return player.bet + player.chips;
  }
  const opponentCap = Math.min(...opponents.map(o => o.bet + o.chips));
  return Math.min(player.bet + player.chips, opponentCap);
}
```

#### `distributePot(winners: Player[], pot: number): WinnerInfo[]`
```typescript
function distributePot(winners: Player[], pot: number): WinnerInfo[] {
  const share = Math.floor(pot / winners.length);
  const remainder = pot % winners.length;
  
  return winners.map((winner, index) => ({
    playerId: winner.id,
    name: winner.name,
    amount: share + (index === 0 ? remainder : 0),
    description: winners.length > 1 ? 'Pozo dividido' : 'Ganador'
  }));
}
```

---

## 📡 Eventos WebSocket

### Mensajes del Cliente → Servidor

| Tipo | Payload | Descripción |
|------|---------|-------------|
| `join` | `{ name: string }` | Unirse a la mesa |
| `action` | `{ type: 'fold' \| 'check' \| 'call' \| 'raise', amount?: number }` | Realizar acción |
| `declare-winners` | `{ winnerIds: string[], description?: string }` | Declarar ganadores |
| `admin:reset` | `{ token: string }` | Reset administrativo |
| `start` | `{}` | Solicitar nueva mano (si está en waiting) |

---

### Mensajes del Servidor → Cliente

| Tipo | Payload | Descripción | Cuándo se envía |
|------|---------|-------------|-----------------|
| `welcome` | `{ message: string, state: TableState }` | Bienvenida al conectarse | Al abrir conexión |
| `joined` | `{ player: PlayerState }` | Confirmación de unión | Después de `join` exitoso |
| `state` | `TableState` | Estado completo de la mesa | Broadcast después de cualquier cambio |
| `error` | `{ message: string }` | Error del servidor | Cualquier error |
| `ack` | `{ message: string }` | Confirmación (reset) | Después de `admin:reset` |
| `reset` | `{}` | Notificación de reset forzado | Cuando se fuerza reset |

---

### Eventos Implícitos (a través de `state`)

El servidor NO envía eventos individuales como `PLAYER_JOINED`, `BET_PLACED`, etc.  
En su lugar, **siempre envía el estado completo** mediante el evento `state`.

El frontend debe:
1. Escuchar solo `state`
2. Comparar con el estado anterior para detectar cambios
3. Actualizar la UI según corresponda

**Razón de diseño:** Simplifica la lógica del servidor y garantiza sincronización completa.

---

## 🔄 Flujo Completo de una Mano

### 1. Inicio de Mano (`startHand`)

```
Estado inicial: phase = 'waiting'

1. Validar: Al menos 2 jugadores con fichas > 0
2. Determinar nuevo dealer (rotar desde el anterior)
3. Determinar small blind (siguiente al dealer)
4. Determinar big blind (siguiente al small blind)
5. Resetear jugadores: folded=false, allIn=false, bet=0, hasActed=false
6. Colocar ciegas:
   - Small blind: $20 (o todas las fichas si tiene menos)
   - Big blind: $40 (o todas las fichas si tiene menos)
7. Actualizar pozo: pot += (smallBlind + bigBlind)
8. Establecer currentBet = $40 (big blind)
9. Establecer minRaise = $40 (big blind)
10. Determinar primer jugador en actuar (siguiente al big blind)
11. Cambiar phase = 'preflop'
12. Cambiar status = 'in-progress'
13. Iniciar timer de 30 segundos
14. Broadcast state
```

---

### 2. Ronda Pre-Flop

```
1. Jugador actual recibe turno (currentPlayerId = primer jugador después del big blind)
2. Timer de 30 segundos inicia (actionDeadline = Date.now() + 30000)
3. Jugador puede:
   - Fold: Se retira
   - Call: Iguala la apuesta del big blind ($40)
   - Raise: Sube la apuesta (mínimo $80 = $40 + $40)
4. Después de cada acción:
   - Si es raise: resetear hasActed de otros jugadores
   - Avanzar al siguiente jugador activo
   - Reiniciar timer
5. Ronda termina cuando:
   - Todos los jugadores activos igualaron la apuesta (bet === currentBet y hasActed=true)
   - O solo queda 1 jugador activo (todos los demás fold)
6. Al terminar: advancePhase() → 'flop'
```

---

### 3. Rondas Post-Flop (Flop, Turn, River)

```
1. Resetear apuestas: bet = 0, hasActed = false
2. Resetear currentBet = 0, minRaise = $40
3. Avanzar fase: 'flop' → 'turn' → 'river'
4. Determinar primer jugador en actuar (siguiente al dealer)
5. Iniciar ronda (igual que pre-flop pero sin ciegas)
6. Ronda termina igual que pre-flop
```

---

### 4. Finalización de Mano

#### Opción A: Solo queda 1 jugador (fold automático)

```
1. Detectado en advanceTurn(): activePlayers.length === 1
2. Ganador = único jugador activo
3. awardPot([ganador], "Todos los demás se retiraron")
4. Repartir pozo completo al ganador
5. Cambiar status = 'showdown'
6. Mostrar winners en UI
7. Después de 8 segundos: finishHand()
```

#### Opción B: Llegamos a showdown (river completo)

```
1. Después de river: advancePhase() → 'showdown'
2. prepareWinnerSelection():
   - status = 'awaiting-winner'
   - winnerSelection.required = true
   - winnerSelection.contenders = jugadores activos
3. UI muestra selector de ganadores
4. Cualquier jugador puede declarar ganadores:
   - declareWinners(winnerIds, description)
5. Validar: winnerIds válidos y no vacíos
6. awardPot(winners, description):
   - Dividir pozo entre ganadores (equitativamente)
   - Si hay resto, dárselo al primer ganador
   - Actualizar chips de ganadores
7. Cambiar status = 'showdown'
8. Mostrar winners
9. Después de 8 segundos: finishHand()
```

---

### 5. Finalización y Nueva Mano

```
finishHand():
1. Limpiar timers
2. Después de 8 segundos (SHOWDOWN_DELAY_MS):
   - resetHandState():
     * pot = 0
     * phase = 'waiting'
     * status = 'waiting'
     * currentBet = 0
     * currentPlayerSeat = null
     * winners = null
     * winnerSelection = null
   - Broadcast state
   - scheduleNextHand():
     * Si hay >= 2 jugadores con fichas:
       - Después de 1.5 segundos → startHand()
```

---

## 🎯 Lógica de Turnos

### Determinar Siguiente Jugador

```typescript
function getNextPlayer(currentSeat: number, players: Player[]): number | null {
  let nextSeat = currentSeat;
  const startSeat = currentSeat;
  
  do {
    nextSeat = (nextSeat + 1) % MAX_PLAYERS;
    const candidate = players[nextSeat];
    
    // Debe existir, no estar fold, y no estar all-in
    if (candidate && !candidate.folded && !candidate.allIn) {
      // Debe tener fichas
      if (candidate.chips > 0) {
        // Debe tener que actuar (bet diferente o no ha actuado)
        if (candidate.bet !== currentBet || !candidate.hasActed) {
          return nextSeat;
        }
      }
    }
  } while (nextSeat !== startSeat);
  
  // Si llegamos aquí, no hay más jugadores que deban actuar
  return null;
}
```

### Detección de Fin de Ronda

```typescript
function shouldAdvanceRound(players: Player[], currentBet: number): boolean {
  // Si solo queda 1 jugador activo, la ronda termina
  const activePlayers = players.filter(p => p && !p.folded);
  if (activePlayers.length <= 1) {
    return true;
  }
  
  // Si no hay jugadores que deban actuar, la ronda termina
  const mustAct = playersThatMustAct(players, currentBet);
  return mustAct.length === 0;
}
```

---

## 💰 Sistema de Pozo

### Consolidación de Apuestas

```
Al final de cada ronda (antes de avanzar fase):
1. Todas las apuestas en "bet" ya están en el pozo
2. No hay consolidación adicional necesaria
3. Solo se resetea bet = 0 para la siguiente ronda
```

### Reparto de Pozo

```
Cuando se declaran ganadores:
1. Si hay 1 ganador: recibe todo el pozo
2. Si hay N ganadores: dividir equitativamente
   - share = Math.floor(pot / N)
   - remainder = pot % N
   - Primer ganador: share + remainder
   - Resto de ganadores: share
3. Actualizar chips de cada ganador
4. Resetear pot = 0
```

### Side Pots (Opcional, simplificado)

**Nota:** Actualmente NO se implementan side pots.  
Si un jugador tiene menos fichas que otros, simplemente se limita el máximo de apuesta mediante `maxBetForPlayer()`.

---

## ⏱️ Timer de 30 Segundos

### Implementación

```typescript
// Backend
scheduleActionTimer() {
  if (this.actionTimer) {
    clearTimeout(this.actionTimer);
  }
  
  const player = this.getCurrentPlayer();
  if (!player) {
    this.actionDeadline = null;
    return;
  }
  
  this.actionDeadline = Date.now() + ACTION_TIME_MS; // 30000ms
  this.actionTimer = setTimeout(() => {
    this.handleTimeout(player.id);
  }, ACTION_TIME_MS);
}

handleTimeout(playerId: string) {
  const player = this.getPlayerById(playerId);
  if (!player || player.folded || player.chips === 0) {
    this.advanceTurn();
    return;
  }
  
  // Auto-check si está igualado, fold si no
  if (player.bet === this.currentBet) {
    this.handleAction(player.id, { type: 'check' }, true);
  } else {
    this.handleAction(player.id, { type: 'fold' }, true);
  }
}
```

### Sincronización Frontend

```typescript
// Frontend
updateTimer(table: TableState | null) {
  if (!table?.actionDeadline || !this.isMyTurn()) {
    this.timeLeft.set(0);
    return;
  }
  
  const update = () => {
    const remaining = Math.max(0, table.actionDeadline! - Date.now());
    this.timeLeft.set(Math.ceil(remaining / 1000));
    
    if (remaining <= 0) {
      clearInterval(this.timerHandle);
    }
  };
  
  update(); // Inmediato
  this.timerHandle = setInterval(update, 250); // Actualizar cada 250ms
}
```

---

## 📊 Diagrama del Flujo

```
[WAITING]
   |
   v
[startHand] (si >= 2 jugadores)
   |
   v
[PRE-FLOP]
   |-- Colocar ciegas ($20/$40)
   |-- Primer jugador después del BB
   |
   v
[Jugador Actúa]
   |-- Fold → Siguiente jugador
   |-- Call → Siguiente jugador
   |-- Raise → Reset hasActed, siguiente jugador
   |
   v
[¿Ronda Completa?]
   |-- NO → Siguiente jugador
   |-- SÍ → [ADVANCE PHASE]
   |
   v
[FLOP/TURN/RIVER]
   |-- Reset bets
   |-- Primer jugador después del dealer
   |
   v
[Jugador Actúa] (mismo flujo)
   |
   v
[¿Ronda Completa?]
   |-- NO → Siguiente jugador
   |-- SÍ → ¿Es River?
   |       |-- NO → [ADVANCE PHASE]
   |       |-- SÍ → [SHOWDOWN]
   |
   v
[SHOWDOWN]
   |-- [awaiting-winner]
   |-- Selección manual de ganadores
   |-- Repartir pozo
   |
   v
[FINISH HAND]
   |-- Esperar 8 segundos
   |
   v
[WAITING] (loop)
```

---

## 🔒 Reglas Especiales

### All-In

- Un jugador va all-in cuando apuesta todas sus fichas.
- No puede actuar más en esa mano (aunque sobreviva).
- El máximo de apuesta para otros jugadores se limita al stack del all-in.
- Si todos van all-in (o solo quedan all-in), la ronda termina inmediatamente.

### Desconexión

- Si un jugador se desconecta durante una mano:
  - Si NO ha actuado: se marca como `fold` automáticamente.
  - Si YA actuó: continúa en la mano (pero no puede actuar más).
- El asiento queda libre para unirse después.

### Eliminación

- Un jugador se elimina cuando `chips === 0`.
- NO puede participar en nuevas manos.
- El asiento queda libre para otro jugador.

---

## 📝 Notas Finales

1. **No hay cartas digitales**: Todo se maneja manualmente.
2. **Ganador manual**: Siempre se selecciona manualmente después del river.
3. **Sincronización**: El servidor SIEMPRE envía el estado completo (`state`).
4. **Validaciones**: Todas las validaciones se hacen en el backend.
5. **Timer**: Solo el jugador actual ve el timer.
6. **Compatibilidad**: Este documento es compatible con el código existente.

---

**Última actualización:** Diciembre 2024  
**Versión:** 1.0.0

