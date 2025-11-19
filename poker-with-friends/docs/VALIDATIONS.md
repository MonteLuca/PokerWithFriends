# ✅ Tabla de Validaciones - Poker With Friends

Esta es la tabla completa de todas las validaciones que se realizan en el juego.

## 📋 Índice

1. [Validaciones de Conexión](#validaciones-de-conexión)
2. [Validaciones de Acciones](#validaciones-de-acciones)
3. [Validaciones de Estado](#validaciones-de-estado)
4. [Validaciones de Apuestas](#validaciones-de-apuestas)
5. [Validaciones de Ganadores](#validaciones-de-ganadores)

---

## 🔌 Validaciones de Conexión

### `join`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | Nombre no está vacío | "El nombre es obligatorio" | 🔴 Alta |
| 2 | Nombre único (case-insensitive) | "Ya existe un jugador con ese nombre" | 🔴 Alta |
| 3 | Mesa no está completa (< 4 jugadores) | "La mesa está completa" | 🔴 Alta |
| 4 | Nombre no excede 32 caracteres | Se trunca a 32 caracteres | 🟡 Media |

---

## 🎮 Validaciones de Acciones

### Validaciones Generales (aplican a TODAS las acciones)

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | Jugador está conectado | "Debes unirte primero" | 🔴 Alta |
| 2 | Estado del juego es `'in-progress'` | "El juego no está en curso" | 🔴 Alta |
| 3 | Es el turno del jugador (`currentPlayerId === playerId`) | "No es tu turno" | 🔴 Alta |
| 4 | Jugador NO está `folded` | "Ya te retiraste" | 🔴 Alta |
| 5 | Jugador NO está `allIn` | "Ya estás all-in" | 🔴 Alta |

---

### Validaciones Específicas: `fold`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | ✅ Siempre permitido (si pasa validaciones generales) | - | - |

**Nota:** `fold` no tiene validaciones adicionales.

---

### Validaciones Específicas: `check`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `player.bet === currentBet` | "No puedes pasar, hay una apuesta vigente" | 🔴 Alta |

**Lógica:**
- Si el jugador ya está igualado, puede hacer check.
- Si hay una apuesta pendiente, debe call o raise.

---

### Validaciones Específicas: `call`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `currentBet > player.bet` | "No puedes pagar, ya estás igualado" | 🔴 Alta |
| 2 | `player.chips > 0` | "No tienes fichas para pagar" | 🔴 Alta |

**Lógica:**
- El jugador debe tener fichas para igualar la apuesta.
- Si `currentBet === player.bet`, debe hacer `check` en lugar de `call`.
- Si el jugador tiene menos fichas que lo necesario, va all-in.

---

### Validaciones Específicas: `raise`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `amount` está definido | "Debes especificar el monto" | 🔴 Alta |
| 2 | `amount >= currentBet + minRaise` | "La subida mínima es hasta $X" | 🔴 Alta |
| 3 | `amount <= maxBetForPlayer(player)` | "No puedes apostar más que $X" | 🔴 Alta |
| 4 | `player.chips > 0` | "No tienes fichas para subir" | 🔴 Alta |
| 5 | `amount > player.bet` | "Debes apostar más que tu apuesta actual" | 🔴 Alta |

**Cálculo de `maxBetForPlayer`:**
```typescript
maxBet = min(player.bet + player.chips, min(opponents.bet + opponents.chips))
```

**Ejemplo:**
- `currentBet = 40`
- `minRaise = 40`
- `minTotal = 40 + 40 = 80`
- Jugador debe apostar al menos $80

---

### Validaciones Específicas: `allIn`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `player.chips > 0` | "No tienes fichas para apostar" | 🔴 Alta |

**Nota:** `allIn` es automático cuando el jugador apuesta todas sus fichas (ya sea en call o raise).

---

## 🎲 Validaciones de Estado

### `startHand`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `phase === 'waiting'` | "Ya hay una mano en curso" | 🔴 Alta |
| 2 | Jugadores activos (con fichas) >= 2 | - | 🔴 Alta |
| 3 | Al menos 2 jugadores tienen fichas > 0 | - | 🔴 Alta |

**Lógica:**
- Solo se puede iniciar una mano si hay al menos 2 jugadores con fichas.
- Si la fase no es `'waiting'`, se ignora la solicitud.

---

### `advancePhase`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | Ronda actual está completa | - | 🔴 Alta |
| 2 | No está en `'showdown'` o `'waiting'` | - | 🔴 Alta |

**Lógica:**
- Solo avanza si todos los jugadores activos igualaron o están all-in.
- O si solo queda 1 jugador activo.

---

### `placeBlind` (Small/Big Blind)

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | Jugador existe | - | 🔴 Alta |
| 2 | Jugador tiene fichas | - | 🔴 Alta |

**Lógica:**
- Si el jugador tiene menos fichas que la ciega, apuesta todas sus fichas (all-in).

---

## 💰 Validaciones de Apuestas

### Cálculo de Apuestas

| Concepto | Fórmula | Nota |
|----------|---------|------|
| **To Call** | `currentBet - player.bet` | Cantidad para igualar |
| **Min Raise** | `currentBet + minRaise` | Apuesta mínima para subir |
| **Max Bet** | `min(player.bet + player.chips, min(opponents.bet + opponents.chips))` | Límite por stack más pequeño |

### Ejemplos

**Escenario 1: Pre-flop normal**
- `currentBet = 40` (big blind)
- `minRaise = 40`
- Jugador quiere hacer raise
- ✅ `amount >= 80` (40 + 40)
- ✅ `amount <= maxBet`

**Escenario 2: Jugador con pocas fichas**
- Jugador tiene $25
- `currentBet = 40`
- Puede hacer `call` con $25 (all-in)
- NO puede hacer `raise` (no alcanza el mínimo)

**Escenario 3: All-in limita el máximo**
- Jugador A: $1000
- Jugador B: $50 (all-in)
- `currentBet = 40`
- Jugador A puede apostar máximo: $50 (limitado por B)

---

## 🏆 Validaciones de Ganadores

### `declareWinners`

| # | Validación | Error | Prioridad |
|---|-----------|-------|-----------|
| 1 | `status === 'awaiting-winner'` | "No se está esperando la selección de un ganador" | 🔴 Alta |
| 2 | `winnerSelection?.required === true` | "No se está esperando la selección de un ganador" | 🔴 Alta |
| 3 | `winnerIds` es un array | "Debes elegir al menos un jugador" | 🔴 Alta |
| 4 | `winnerIds.length > 0` | "Debes elegir al menos un jugador ganador" | 🔴 Alta |
| 5 | Todos los IDs son contendientes válidos | "Alguno de los jugadores seleccionados no participa en la mano" | 🔴 Alta |
| 6 | Todos los ganadores existen y no están folded | "No hay jugadores válidos para asignar el pozo" | 🔴 Alta |

**Lógica:**
- Solo los jugadores que no se retiraron pueden ganar.
- Se validan contra `winnerSelection.contenders`.

---

## ⏱️ Validaciones de Timer

### Timeout Automático

| Condición | Acción Automática | Nota |
|-----------|-------------------|------|
| Timer expira y jugador está igualado | Auto-`check` | Se procesa como acción automática |
| Timer expira y jugador NO está igualado | Auto-`fold` | Se procesa como acción automática |
| Jugador ya está `folded` o `allIn` | Se ignora timeout | No se procesa acción |

---

## 🔄 Validaciones de Turnos

### `advanceTurn`

| # | Validación | Lógica |
|---|-----------|--------|
| 1 | Jugador actual existe | Si no existe, se busca el siguiente |
| 2 | Jugador actual NO está `folded` | Se salta jugadores fold |
| 3 | Jugador actual NO está `allIn` | Se salta jugadores all-in |
| 4 | Jugador actual debe actuar | `bet !== currentBet` O `!hasActed` |

**Lógica de detección de fin de ronda:**
- Si solo queda 1 jugador activo → termina la mano
- Si no hay jugadores que deban actuar → avanza fase

---

## 📊 Matriz de Validaciones por Acción

| Validación | Fold | Check | Call | Raise |
|------------|:----:|:-----:|:----:|:-----:|
| Es tu turno | ✅ | ✅ | ✅ | ✅ |
| NO estás fold | ✅ | ✅ | ✅ | ✅ |
| NO estás all-in | ✅ | ✅ | ✅ | ✅ |
| Tienes fichas | ❌ | ❌ | ✅ | ✅ |
| Estás igualado | ❌ | ✅ | ❌ | ❌ |
| Hay apuesta pendiente | ❌ | ❌ | ✅ | ✅ |
| Amount definido | ❌ | ❌ | ❌ | ✅ |
| Amount >= mínimo | ❌ | ❌ | ❌ | ✅ |
| Amount <= máximo | ❌ | ❌ | ❌ | ✅ |

---

## 🎯 Prioridades de Error

| Prioridad | Significado | Ejemplo |
|-----------|-------------|---------|
| 🔴 **Alta** | Bloquea la acción completamente | "No es tu turno" |
| 🟡 **Media** | Advertencia, pero se procesa | Nombre truncado a 32 caracteres |
| 🟢 **Baja** | Informativo | - |

---

## 📝 Notas Importantes

1. **Validaciones en Backend**: Todas las validaciones se hacen en el backend. El frontend puede pre-validar para UX, pero el backend es la fuente de verdad.

2. **Mensajes de Error**: Todos los errores se envían al cliente mediante el evento `error` con un mensaje descriptivo.

3. **Estado Consistente**: Después de cualquier validación fallida, el estado NO cambia y se mantiene el turno actual.

4. **Validaciones en Orden**: Las validaciones se ejecutan en orden de prioridad. Si una falla, las siguientes NO se ejecutan.

5. **Timeout = Validación Automática**: Cuando expira el timer, se ejecuta una acción automática (check o fold), que pasa por las mismas validaciones.

---

**Última actualización:** Diciembre 2024  
**Versión:** 1.0.0

