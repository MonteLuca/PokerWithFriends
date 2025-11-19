# 🔄 Diagrama Completo del Flujo de una Mano

## 📊 Diagrama de Flujo Detallado

```
┌─────────────────────────────────────────────────────────────────┐
│                         [WAITING]                               │
│                  (Esperando jugadores para iniciar)             │
│                                                                  │
│  Condiciones:                                                   │
│  - phase = 'waiting'                                           │
│  - status = 'waiting'                                          │
│  - pot = 0                                                     │
│  - currentBet = 0                                              │
│  - currentPlayerSeat = null                                    │
└────────────────────────────┬────────────────────────────────────┘
                             │
                    ¿>=2 jugadores con fichas?
                             │
                    ┌────────┴────────┐
                    │                 │
                  NO                SÍ
                    │                 │
                    │                 ▼
                    │        ┌─────────────────────┐
                    │        │    [startHand]      │
                    │        │                     │
                    │        │  1. Determinar      │
                    │        │     nuevo dealer    │
                    │        │  2. Determinar      │
                    │        │     ciegas (SB/BB)  │
                    │        │  3. Reset jugadores │
                    │        │  4. Colocar ciegas  │
                    │        │  5. phase = 'preflop'│
                    │        │  6. status = 'in-progress'│
                    │        │  7. Primer turno    │
                    │        │  8. Iniciar timer   │
                    │        └──────────┬──────────┘
                    │                   │
                    │                   ▼
                    │        ┌─────────────────────┐
                    │        │    [PRE-FLOP]       │
                    │        │                     │
                    │        │  - BB: $40          │
                    │        │  - Primer jugador   │
                    │        │    después del BB   │
                    │        │  - Timer: 30s       │
                    │        └──────────┬──────────┘
                    │                   │
                    └───────────────────┼───────────────────────┐
                                        │                       │
                                        ▼                       │
                            ┌─────────────────────┐            │
                            │  [Jugador Actúa]    │            │
                            │                     │            │
                            │  Acciones:          │            │
                            │  - Fold             │            │
                            │  - Check            │            │
                            │  - Call             │            │
                            │  - Raise            │            │
                            └──────────┬──────────┘            │
                                       │                        │
                                       ▼                        │
                            ┌─────────────────────┐            │
                            │ ¿Ronda Completa?    │            │
                            │                     │            │
                            │ Condiciones:        │            │
                            │ - Todos igualaron   │            │
                            │   (bet ===          │            │
                            │    currentBet &&    │            │
                            │    hasActed)        │            │
                            │ - O solo queda 1    │            │
                            │   jugador activo    │            │
                            └──────────┬──────────┘            │
                           NO          │          SÍ            │
                                       │                        │
                                       ▼                        │
                            ┌─────────────────────┐            │
                            │ [Siguiente Jugador] │            │
                            │                     │            │
                            │ - Avanzar asiento   │            │
                            │ - Saltar fold/allIn │            │
                            │ - Reiniciar timer   │            │
                            └──────────┬──────────┘            │
                                       │                        │
                                       └────────────────────────┘
                                                       │
                                                       ▼
                                        ┌─────────────────────┐
                                        │ ¿Es River completa? │
                                        └──────────┬──────────┘
                                          NO       │      SÍ
                                                   │       │
                                                   ▼       ▼
                                        ┌─────────────────────┐
                                        │  [ADVANCE PHASE]    │
                                        │                     │
                                        │  - Reset bets       │
                                        │  - Reset currentBet │
                                        │  - Avanzar fase:    │
                                        │    preflop → flop   │
                                        │    flop → turn      │
                                        │    turn → river     │
                                        │  - Primer jugador   │
                                        │    después dealer   │
                                        │  - Reiniciar timer  │
                                        └──────────┬──────────┘
                                                   │
                                                   ▼
                                        ┌─────────────────────┐
                                        │ [FLOP/TURN/RIVER]   │
                                        │                     │
                                        │  Mismo flujo que    │
                                        │  pre-flop pero sin  │
                                        │  ciegas             │
                                        └──────────┬──────────┘
                                                   │
                                                   │ (loop)
                                                   │
                                                   ▼
                                        ┌─────────────────────┐
                                        │    [SHOWDOWN]       │
                                        │                     │
                                        │  Después de river   │
                                        │  completa:          │
                                        │  - status =         │
                                        │    'awaiting-winner'│
                                        │  - Mostrar          │
                                        │    contendientes    │
                                        │  - Esperar          │
                                        │    selección manual │
                                        └──────────┬──────────┘
                                                   │
                                                   ▼
                                        ┌─────────────────────┐
                                        │  [declareWinners]   │
                                        │                     │
                                        │  - Validar IDs      │
                                        │  - Repartir pozo    │
                                        │  - Actualizar chips │
                                        │  - status =         │
                                        │    'showdown'       │
                                        └──────────┬──────────┘
                                                   │
                                                   ▼
                                        ┌─────────────────────┐
                                        │   [FINISH HAND]     │
                                        │                     │
                                        │  - Mostrar winners  │
                                        │  - Esperar 8s       │
                                        │  - resetHandState() │
                                        │  - scheduleNextHand()│
                                        └──────────┬──────────┘
                                                   │
                                                   ▼
                                        ┌─────────────────────┐
                                        │     [WAITING]       │
                                        │                     │
                                        │  (Loop - vuelve al  │
                                        │   inicio)           │
                                        └─────────────────────┘
```

---

## 🔍 Puntos Clave del Flujo

### 1. Inicio de Mano (`startHand`)

**Pre-condiciones:**
- `phase === 'waiting'`
- Al menos 2 jugadores con fichas > 0

**Proceso:**
1. Determinar nuevo dealer (rotar desde el anterior)
2. Determinar small blind (siguiente al dealer)
3. Determinar big blind (siguiente al small blind)
4. Resetear todos los jugadores (`folded=false`, `allIn=false`, `bet=0`, `hasActed=false`)
5. Colocar ciegas:
   - Small blind: $20 (o todas las fichas si tiene menos)
   - Big blind: $40 (o todas las fichas si tiene menos)
6. Actualizar pozo: `pot += (smallBlind + bigBlind)`
7. Establecer `currentBet = $40` (big blind)
8. Establecer `minRaise = $40` (big blind)
9. Determinar primer jugador en actuar (siguiente al big blind)
10. Cambiar `phase = 'preflop'`
11. Cambiar `status = 'in-progress'`
12. Iniciar timer de 30 segundos (`actionDeadline = Date.now() + 30000`)

**Post-condiciones:**
- `phase === 'preflop'`
- `status === 'in-progress'`
- `currentBet === 40`
- Hay un jugador actual (`currentPlayerSeat !== null`)

---

### 2. Ronda Pre-Flop

**Inicio:**
- Primer jugador después del big blind
- `currentBet = 40`
- `minRaise = 40`

**Flujo de turnos:**
1. Jugador recibe turno (`currentPlayerId` se establece)
2. Timer inicia (30 segundos)
3. Jugador puede:
   - **Fold**: Se retira, `folded = true`
   - **Check**: Solo si `bet === currentBet`
   - **Call**: Iguala la apuesta (`bet = currentBet`)
   - **Raise**: Sube la apuesta (mínimo `currentBet + minRaise`)

**Después de cada acción:**
- Si es **raise**: Resetear `hasActed` de otros jugadores activos
- Marcar `hasActed = true` del jugador que actuó
- Avanzar al siguiente jugador activo
- Reiniciar timer

**Fin de ronda:**
- Cuando todos los jugadores activos igualaron (`bet === currentBet && hasActed === true`)
- O cuando solo queda 1 jugador activo (todos los demás fold)

**Transición:**
- `advancePhase()` → `phase = 'flop'`

---

### 3. Rondas Post-Flop (Flop, Turn, River)

**Inicio de cada ronda:**
1. Resetear apuestas: `bet = 0`, `hasActed = false` para todos los jugadores activos
2. Resetear `currentBet = 0`
3. Resetear `minRaise = 40` (big blind)
4. Avanzar fase: `preflop → flop`, `flop → turn`, `turn → river`
5. Determinar primer jugador en actuar (siguiente al dealer)
6. Iniciar timer

**Flujo:**
- Idéntico al pre-flop, pero sin ciegas
- Los jugadores pueden hacer check si no hay apuesta (`currentBet === 0`)

**Fin de ronda:**
- Mismo que pre-flop

**Transición:**
- `flop` → `turn`
- `turn` → `river`
- `river` → `showdown`

---

### 4. Showdown

**Inicio:**
- Después de river completo
- `phase = 'showdown'`
- `status = 'awaiting-winner'`

**Proceso:**
1. `prepareWinnerSelection()`:
   - Filtrar jugadores activos (no fold)
   - Crear `winnerSelection.contenders`
   - Establecer `winnerSelection.required = true`
   - Limpiar timer

2. UI muestra selector de ganadores

3. Cualquier jugador puede `declareWinners(winnerIds, description)`:
   - Validar IDs
   - Validar que sean contendientes válidos
   - Repartir pozo

4. `awardPot(winners, description)`:
   - Dividir pozo entre ganadores (equitativamente)
   - Si hay resto, dárselo al primer ganador
   - Actualizar `chips` de cada ganador
   - Crear `winners` array
   - Cambiar `status = 'showdown'`

5. Mostrar winners en UI

6. Después de 8 segundos: `finishHand()`

---

### 5. Finalización y Nueva Mano

**`finishHand()`:**
1. Limpiar timers (`actionTimer`, `nextHandTimer`)
2. Esperar 8 segundos (`SHOWDOWN_DELAY_MS`)
3. `resetHandState()`:
   - `pot = 0`
   - `phase = 'waiting'`
   - `status = 'waiting'`
   - `currentBet = 0`
   - `currentPlayerSeat = null`
   - `actionDeadline = null`
   - `winners = null`
   - `winnerSelection = null`
4. `broadcastState()`
5. `scheduleNextHand()`:
   - Si hay >= 2 jugadores con fichas:
     - Esperar 1.5 segundos
     - `startHand()` (loop)

---

## 🎯 Casos Especiales

### Caso 1: Todos se retiran antes del showdown

**Flujo:**
```
[Jugador Actúa] → Fold → [Siguiente] → ... → [Solo queda 1]
                                                    │
                                                    ▼
                                        ┌─────────────────────┐
                                        │  [awardPot]         │
                                        │  - Ganador automático│
                                        │  - Repartir pozo    │
                                        └─────────────────────┘
```

### Caso 2: All-in limita el máximo

**Ejemplo:**
- Jugador A: $1000
- Jugador B: $50 (all-in)
- `currentBet = 40`

**Resultado:**
- Jugador A puede apostar máximo: $50 (limitado por B)
- Si A apuesta más, se ajusta automáticamente

### Caso 3: Timeout automático

**Flujo:**
```
[Timer expira] → [handleTimeout] → ¿Está igualado?
                                         │
                        ┌────────────────┴────────────────┐
                        │                                 │
                      SÍ                                 NO
                        │                                 │
                        ▼                                 ▼
                [Auto-Check]                        [Auto-Fold]
```

---

## 📝 Notas Importantes

1. **El pozo se actualiza inmediatamente**: Cada apuesta se suma al pozo al momento de realizarse.

2. **Las apuestas se resetean entre rondas**: Al avanzar fase, todas las apuestas (`bet`) se resetean a 0, pero el pozo ya contiene todo el dinero.

3. **El timer se reinicia con cada turno**: Cada vez que cambia el jugador actual, el timer se reinicia a 30 segundos.

4. **La selección de ganadores es manual**: Después del river, siempre se requiere selección manual, sin importar cuántos jugadores quedan.

5. **El dealer rota automáticamente**: Al iniciar una nueva mano, el dealer avanza al siguiente jugador activo.

---

**Última actualización:** Diciembre 2024  
**Versión:** 1.0.0

