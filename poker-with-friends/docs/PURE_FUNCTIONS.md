# 🔧 Funciones Puras del Juego - Referencia

Este documento contiene las funciones puras de lógica del juego. Estas funciones pueden ser usadas tanto en el backend como en el frontend para validaciones y cálculos.

## 📋 Índice

1. [Funciones de Apuestas](#funciones-de-apuestas)
2. [Funciones de Turnos](#funciones-de-turnos)
3. [Funciones de Rondas](#funciones-de-rondas)
4. [Funciones de Validación](#funciones-de-validación)
5. [Funciones de Pozo](#funciones-de-pozo)

---

## 💰 Funciones de Apuestas

### `placeBlind(player: Player, amount: number): BetResult`

Coloca una ciega (pequeña o grande).

```typescript
interface BetResult {
  success: boolean;
  newChips: number;
  newBet: number;
  potContribution: number;
  isAllIn: boolean;
  error?: string;
}

function placeBlind(player: Player, amount: number): BetResult {
  if (player.chips <= 0) {
    return { 
      success: false, 
      error: "El jugador no tiene fichas",
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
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

---

### `call(player: Player, currentBet: number): BetResult`

Calcula el resultado de un call.

```typescript
function call(player: Player, currentBet: number): BetResult {
  const toCall = currentBet - player.bet;
  
  // Si ya está igualado, es un check
  if (toCall <= 0) {
    return {
      success: true,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
  // Si no tiene fichas
  if (player.chips <= 0) {
    return {
      success: false,
      error: "No tienes fichas para pagar",
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
  const contribution = Math.min(toCall, player.chips);
  const newChips = player.chips - contribution;
  const newBet = player.bet + contribution;
  
  // All-in si no tiene fichas o si no igualó completamente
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

---

### `check(player: Player, currentBet: number): ValidationResult`

Valida si un check es válido.

```typescript
interface ValidationResult {
  success: boolean;
  error?: string;
}

function check(player: Player, currentBet: number): ValidationResult {
  if (player.bet !== currentBet) {
    return {
      success: false,
      error: "No puedes pasar, hay una apuesta vigente"
    };
  }
  
  return { success: true };
}
```

---

### `raise(player: Player, targetAmount: number, currentBet: number, minRaise: number, maxBet: number): BetResult`

Calcula el resultado de un raise.

```typescript
function raise(
  player: Player, 
  targetAmount: number, 
  currentBet: number, 
  minRaise: number, 
  maxBet: number
): BetResult {
  // Validar mínimo
  const minTotal = currentBet + minRaise;
  if (targetAmount < minTotal) {
    return {
      success: false,
      error: `La subida mínima es hasta $${minTotal}`,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
  // Validar máximo
  if (targetAmount > maxBet) {
    return {
      success: false,
      error: `No puedes apostar más que $${maxBet}`,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
  // Si no tiene fichas
  if (player.chips <= 0) {
    return {
      success: false,
      error: "No tienes fichas para subir",
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false
    };
  }
  
  const raiseAmount = targetAmount - player.bet;
  const contribution = Math.min(raiseAmount, player.chips);
  const newChips = player.chips - contribution;
  const newBet = player.bet + contribution;
  const isAllIn = newChips === 0;
  
  // Nuevo minRaise es el monto de la subida o BIG_BLIND, lo que sea mayor
  const newMinRaise = Math.max(raiseAmount, BIG_BLIND);
  
  return {
    success: true,
    newChips,
    newBet,
    potContribution: contribution,
    isAllIn,
    newMinRaise
  };
}
```

---

### `fold(): ValidationResult`

Fold siempre es válido.

```typescript
function fold(): ValidationResult {
  return { success: true };
}
```

---

### `calculateMaxBet(player: Player, opponents: Player[]): number`

Calcula la apuesta máxima permitida para un jugador.

```typescript
function calculateMaxBet(player: Player, opponents: Player[]): number {
  // Si no hay oponentes, puede apostar todas sus fichas
  if (opponents.length === 0) {
    return player.bet + player.chips;
  }
  
  // El máximo está limitado por el jugador con menos fichas
  const opponentCap = Math.min(
    ...opponents
      .filter(o => o && !o.folded)
      .map(o => o.bet + o.chips)
  );
  
  return Math.min(player.bet + player.chips, opponentCap);
}
```

---

## 🔄 Funciones de Turnos

### `nextActiveSeat(fromSeat: number, players: Player[], skipFolded: boolean = true): number`

Encuentra el siguiente asiento activo.

```typescript
const MAX_PLAYERS = 4;

function nextActiveSeat(
  fromSeat: number, 
  players: Player[], 
  skipFolded: boolean = true
): number {
  let seat = fromSeat;
  const startSeat = fromSeat;
  
  do {
    seat = (seat + 1) % MAX_PLAYERS;
    const candidate = players[seat];
    
    if (candidate && candidate.chips > 0) {
      if (!skipFolded || !candidate.folded) {
        return seat;
      }
    }
  } while (seat !== startSeat);
  
  // Si no encontró ninguno, retornar el mismo
  return fromSeat;
}
```

---

### `playersThatMustAct(players: Player[], currentBet: number): Player[]`

Obtiene los jugadores que aún deben actuar en la ronda.

```typescript
function playersThatMustAct(players: Player[], currentBet: number): Player[] {
  return players.filter(p => 
    p &&                          // Jugador existe
    !p.folded &&                  // No está fold
    !p.allIn &&                   // No está all-in
    (                             // Y debe actuar porque:
      p.bet !== currentBet ||     // No está igualado O
      !p.hasActed                 // No ha actuado aún
    )
  );
}
```

---

### `isRoundComplete(players: Player[], currentBet: number): boolean`

Determina si una ronda está completa.

```typescript
function isRoundComplete(players: Player[], currentBet: number): boolean {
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

### `getNextPlayer(currentSeat: number, players: Player[], currentBet: number): number | null`

Obtiene el siguiente jugador que debe actuar.

```typescript
function getNextPlayer(
  currentSeat: number, 
  players: Player[], 
  currentBet: number
): number | null {
  const mustAct = playersThatMustAct(players, currentBet);
  
  if (mustAct.length === 0) {
    return null; // Ronda completa
  }
  
  // Buscar el siguiente jugador que debe actuar
  let nextSeat = currentSeat;
  const startSeat = currentSeat;
  
  do {
    nextSeat = (nextSeat + 1) % MAX_PLAYERS;
    const candidate = players[nextSeat];
    
    if (candidate && 
        !candidate.folded && 
        !candidate.allIn && 
        candidate.chips > 0 &&
        (candidate.bet !== currentBet || !candidate.hasActed)) {
      return nextSeat;
    }
  } while (nextSeat !== startSeat);
  
  return null; // No se encontró (no debería pasar)
}
```

---

## 🎲 Funciones de Rondas

### `advanceRound(currentPhase: GamePhase): GamePhase`

Avanza a la siguiente fase de la ronda.

```typescript
type GamePhase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

function advanceRound(currentPhase: GamePhase): GamePhase {
  switch (currentPhase) {
    case 'preflop': return 'flop';
    case 'flop': return 'turn';
    case 'turn': return 'river';
    case 'river': return 'showdown';
    default: return currentPhase; // 'waiting' o 'showdown' no avanzan
  }
}
```

---

### `resetBetsForRound(players: Player[]): Player[]`

Resetea las apuestas para una nueva ronda (pero mantiene algunas acciones).

```typescript
function resetBetsForRound(players: Player[]): Player[] {
  return players.map(player => {
    if (!player) return player;
    
    const newPlayer = { ...player };
    newPlayer.bet = 0;
    newPlayer.hasActed = false;
    
    // Mantener lastAction solo si es ciega
    if (!['Ciega pequeña', 'Ciega grande'].includes(player.lastAction || '')) {
      newPlayer.lastAction = '';
    }
    
    return newPlayer;
  });
}
```

---

### `determineFirstActionSeat(dealerSeat: number, players: Player[], phase: GamePhase): number`

Determina el primer jugador en actuar en una ronda.

```typescript
function determineFirstActionSeat(
  dealerSeat: number, 
  players: Player[], 
  phase: GamePhase
): number {
  if (phase === 'preflop') {
    // En pre-flop, el primer jugador en actuar es el siguiente al big blind
    // (esto se calcula en startHand, no aquí)
    return nextActiveSeat(dealerSeat, players, 3); // Saltar dealer, SB, BB
  } else {
    // En flop/turn/river, el primer jugador es el siguiente al dealer
    return nextActiveSeat(dealerSeat, players, 1);
  }
}
```

---

## ✅ Funciones de Validación

### `canCheck(player: Player, currentBet: number): boolean`

```typescript
function canCheck(player: Player, currentBet: number): boolean {
  return player.bet === currentBet;
}
```

---

### `canCall(player: Player, currentBet: number): boolean`

```typescript
function canCall(player: Player, currentBet: number): boolean {
  const toCall = currentBet - player.bet;
  return toCall > 0 && player.chips > 0;
}
```

---

### `canRaise(player: Player, currentBet: number, minRaise: number, maxBet: number): boolean`

```typescript
function canRaise(
  player: Player, 
  currentBet: number, 
  minRaise: number, 
  maxBet: number
): boolean {
  if (player.chips <= 0) {
    return false;
  }
  
  const minTotal = currentBet + minRaise;
  return maxBet >= minTotal;
}
```

---

### `validateAction(player: Player, action: PlayerAction, gameState: TableState): ValidationResult`

Valida si una acción es permitida.

```typescript
interface PlayerAction {
  type: 'fold' | 'check' | 'call' | 'raise';
  amount?: number;
}

function validateAction(
  player: Player, 
  action: PlayerAction, 
  gameState: TableState
): ValidationResult {
  // Validaciones generales
  if (gameState.status !== 'in-progress') {
    return { success: false, error: "El juego no está en curso" };
  }
  
  if (gameState.currentPlayerId !== player.id) {
    return { success: false, error: "No es tu turno" };
  }
  
  if (player.folded) {
    return { success: false, error: "Ya te retiraste" };
  }
  
  if (player.allIn) {
    return { success: false, error: "Ya estás all-in" };
  }
  
  // Validaciones específicas por acción
  switch (action.type) {
    case 'fold':
      return { success: true };
      
    case 'check':
      return check(player, gameState.currentBet);
      
    case 'call':
      if (!canCall(player, gameState.currentBet)) {
        return { success: false, error: "No puedes pagar" };
      }
      return { success: true };
      
    case 'raise':
      if (!action.amount) {
        return { success: false, error: "Debes especificar el monto" };
      }
      
      const maxBet = calculateMaxBet(
        player, 
        gameState.players.filter(p => p.id !== player.id)
      );
      
      return raise(
        player, 
        action.amount, 
        gameState.currentBet, 
        gameState.minRaise, 
        maxBet
      );
      
    default:
      return { success: false, error: "Acción desconocida" };
  }
}
```

---

## 💰 Funciones de Pozo

### `distributePot(winners: Player[], pot: number): WinnerInfo[]`

Distribuye el pozo entre los ganadores.

```typescript
interface WinnerInfo {
  playerId: string;
  name: string;
  amount: number;
  description: string;
}

function distributePot(winners: Player[], pot: number): WinnerInfo[] {
  if (winners.length === 0) {
    return [];
  }
  
  const share = Math.floor(pot / winners.length);
  const remainder = pot % winners.length;
  
  return winners.map((winner, index) => ({
    playerId: winner.id,
    name: winner.name,
    amount: share + (index === 0 ? remainder : 0), // El resto va al primer ganador
    description: winners.length > 1 ? 'Pozo dividido' : 'Ganador'
  }));
}
```

---

### `calculatePot(players: Player[]): number`

Calcula el pozo total sumando todas las apuestas.

```typescript
function calculatePot(players: Player[]): number {
  return players
    .filter(p => p)
    .reduce((total, player) => total + player.bet, 0);
}
```

---

## 🔄 Funciones de Inicio de Mano

### `determineDealer(players: Player[], currentDealerSeat: number | null): number`

Determina el nuevo dealer.

```typescript
function determineDealer(
  players: Player[], 
  currentDealerSeat: number | null
): number {
  const activePlayers = players.filter(p => p && p.chips > 0);
  const occupiedSeats = activePlayers.map(p => p.seatIndex).sort((a, b) => a - b);
  
  if (currentDealerSeat === null) {
    return occupiedSeats[0]; // Primer jugador activo
  }
  
  const currentIndex = occupiedSeats.indexOf(currentDealerSeat);
  if (currentIndex === -1) {
    return occupiedSeats[0]; // Dealer anterior ya no está activo
  }
  
  const nextIndex = (currentIndex + 1) % occupiedSeats.length;
  return occupiedSeats[nextIndex];
}
```

---

### `determineBlinds(dealerSeat: number, players: Player[]): { smallBlind: number; bigBlind: number }`

Determina los asientos de las ciegas.

```typescript
function determineBlinds(
  dealerSeat: number, 
  players: Player[]
): { smallBlind: number; bigBlind: number } {
  const smallBlind = nextActiveSeat(dealerSeat, players, 1);
  const bigBlind = nextActiveSeat(smallBlind, players, 1);
  
  return { smallBlind, bigBlind };
}
```

---

**Última actualización:** Diciembre 2024  
**Versión:** 1.0.0

