# 📚 Documentación Completa - Poker With Friends

## 🎯 Propósito

Esta documentación formaliza y completa toda la lógica del juego de Texas Hold'em simplificado, manteniendo compatibilidad total con el código existente.

---

## 📋 Índice de Documentación

### 1. [Lógica del Juego](./GAME_LOGIC.md) 🎲
**Documento principal** que contiene:
- Modelos de estado completos
- Validaciones del juego
- Funciones puras
- Flujo completo de una mano
- Lógica de turnos
- Sistema de pozo
- Timer de 30 segundos

### 2. [Eventos WebSocket](./WEBSOCKET_EVENTS.md) 📡
Especificación completa de:
- Arquitectura de comunicación
- Mensajes Cliente → Servidor
- Mensajes Servidor → Cliente
- Flujo de comunicación
- Manejo de errores
- Tabla de eventos

### 3. [Funciones Puras](./PURE_FUNCTIONS.md) 🔧
Referencia de funciones puras para:
- Apuestas (blind, call, check, raise, fold)
- Turnos (nextPlayer, roundComplete)
- Rondas (advanceRound, resetBets)
- Validaciones (canCheck, canCall, canRaise)
- Pozo (distributePot, calculatePot)

### 4. [Validaciones](./VALIDATIONS.md) ✅
Tabla completa de:
- Validaciones de conexión
- Validaciones de acciones
- Validaciones de estado
- Validaciones de apuestas
- Validaciones de ganadores
- Matriz de validaciones por acción

### 5. [Modelos TypeScript](../src/app/core/models/game-state.types.ts) 📦
Modelos oficiales del estado:
- `PlayerState`
- `TableState`
- `WinnerInfo`
- `GameStatus`, `GamePhase`
- Constantes del juego
- Helpers de creación

---

## 🚀 Inicio Rápido

### Para Desarrolladores Backend

1. Lee [GAME_LOGIC.md](./GAME_LOGIC.md) para entender el flujo completo
2. Revisa [VALIDATIONS.md](./VALIDATIONS.md) para todas las validaciones
3. Usa [PURE_FUNCTIONS.md](./PURE_FUNCTIONS.md) como referencia de funciones

### Para Desarrolladores Frontend

1. Lee [WEBSOCKET_EVENTS.md](./WEBSOCKET_EVENTS.md) para entender la comunicación
2. Usa [game-state.types.ts](../src/app/core/models/game-state.types.ts) para los tipos
3. Revisa [GAME_LOGIC.md](./GAME_LOGIC.md) para entender el flujo del juego

---

## 📊 Diagrama del Flujo de una Mano

```
┌─────────────────────────────────────────────────────────────┐
│                        [WAITING]                            │
│                    (Esperando jugadores)                    │
└────────────────────────────┬────────────────────────────────┘
                             │
                    ¿>=2 jugadores?                           
                             │
                             ▼
                    ┌─────────────────┐
                    │  [startHand]    │
                    │  - Asignar dealer│
                    │  - Asignar ciegas│
                    │  - Colocar ciegas│
                    │  - Fase: preflop │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │   [PRE-FLOP]     │
                    │  - BB: $40       │
                    │  - Primer turno  │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │  [Jugador Actúa] │
                    │  - Fold/Call/    │
                    │    Check/Raise   │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │ ¿Ronda Completa? │
                    │  - Todos igualan │
                    │  - Solo 1 queda  │
                    └────────┬─────────┘
                    NO       │        SÍ
                    │        │        │
                    │        ▼        │
                    │  [Siguiente     │
                    │   Jugador]      │
                    │        │        │
                    │        └────────┘
                    │                 │
                    ▼                 ▼
           ┌─────────────────────────────────┐
           │      ¿Es River completa?        │
           └────────┬────────────────────────┘
            NO      │      SÍ
            │       │       │
            ▼       │       ▼
      [ADVANCE      │  [SHOWDOWN]
       PHASE]       │  - awaiting-winner
      - Flop        │  - Selección manual
      - Turn        │  - Repartir pozo
      - River       │       │
            │       │       ▼
            └───────┼──> [FINISH HAND]
                    │  - Esperar 8s
                    │  - Reset estado
                    │       │
                    └───────┘
                            │
                            ▼
                    ┌───────────────┐
                    │   [WAITING]   │
                    │  (loop)       │
                    └───────────────┘
```

---

## 🔑 Conceptos Clave

### Estados del Juego

- **`waiting`**: Esperando jugadores para iniciar una mano
- **`in-progress`**: Mano en curso (hay apuestas)
- **`awaiting-winner`**: Esperando selección manual del ganador
- **`showdown`**: Mostrando resultados de la mano

### Fases de la Ronda

- **`waiting`**: Sin mano activa
- **`preflop`**: Después de las ciegas, antes del flop
- **`flop`**: Primera ronda post-flop
- **`turn`**: Segunda ronda post-flop
- **`river`**: Tercera ronda post-flop
- **`showdown`**: Selección de ganador

### Acciones del Jugador

- **`fold`**: Retirarse (siempre permitido)
- **`check`**: Pasar (solo si está igualado)
- **`call`**: Igualar apuesta (solo si hay apuesta pendiente)
- **`raise`**: Subir apuesta (mínimo: currentBet + minRaise)

---

## ⚙️ Configuración del Juego

```typescript
const GAME_CONSTANTS = {
  MAX_PLAYERS: 4,              // Máximo de jugadores
  MIN_PLAYERS_TO_START: 2,     // Mínimo para iniciar
  STARTING_STACK: 2000,        // Fichas iniciales
  SMALL_BLIND: 20,             // Ciega pequeña
  BIG_BLIND: 40,               // Ciega grande
  ACTION_TIME_MS: 30000,       // Tiempo por acción (30s)
  SHOWDOWN_DELAY_MS: 8000,     // Delay antes de nueva mano (8s)
};
```

---

## 🎯 Reglas Especiales

### All-In

- Un jugador va all-in cuando apuesta todas sus fichas.
- No puede actuar más en esa mano.
- El máximo de apuesta se limita al stack del jugador all-in.

### Desconexión

- Si un jugador se desconecta durante una mano:
  - Si NO ha actuado: se marca como `fold` automáticamente.
  - Si YA actuó: continúa en la mano pero no puede actuar más.

### Eliminación

- Un jugador se elimina cuando `chips === 0`.
- NO puede participar en nuevas manos.
- El asiento queda libre para otro jugador.

---

## 📝 Notas de Implementación

### Backend (Node.js)

- La clase `PokerTable` implementa toda la lógica del juego.
- El estado se sincroniza mediante `broadcastState()`.
- Todas las validaciones se hacen en el backend.

### Frontend (Angular)

- El servicio `GameService` maneja la comunicación WebSocket.
- El componente `GamePageComponent` maneja la UI y el estado local.
- El frontend compara estados para detectar cambios.

### Compatibilidad

- ✅ **Totalmente compatible** con el código existente.
- ✅ **No rompe** ninguna funcionalidad actual.
- ✅ **Solo agrega** documentación y formalización.

---

## 🔄 Ciclo de Vida de una Mano

1. **Inicio**: `startHand()` cuando hay >= 2 jugadores
2. **Ciegas**: Se colocan automáticamente
3. **Pre-Flop**: Primera ronda de apuestas
4. **Flop/Turn/River**: Rondas post-flop (si aplica)
5. **Showdown**: Selección manual del ganador
6. **Reparto**: Distribución del pozo
7. **Finalización**: Espera 8 segundos y resetea

---

## 📚 Referencias Rápidas

| Necesito... | Ver documento... |
|-------------|------------------|
| Entender el flujo completo | [GAME_LOGIC.md](./GAME_LOGIC.md) |
| Implementar WebSocket | [WEBSOCKET_EVENTS.md](./WEBSOCKET_EVENTS.md) |
| Validar una acción | [VALIDATIONS.md](./VALIDATIONS.md) |
| Calcular una apuesta | [PURE_FUNCTIONS.md](./PURE_FUNCTIONS.md) |
| Tipos TypeScript | [game-state.types.ts](../src/app/core/models/game-state.types.ts) |

---

## 🆘 Preguntas Frecuentes

### ¿Cómo detecto cambios en el frontend?

El servidor solo envía `state`. Compara el estado anterior con el nuevo:

```typescript
oldState.phase !== newState.phase        // Cambio de fase
oldState.currentPlayerId !== newState.currentPlayerId  // Cambio de turno
oldState.pot !== newState.pot            // Cambio de pozo
```

### ¿Cuándo termina una ronda?

Cuando todos los jugadores activos igualaron (`bet === currentBet && hasActed === true`) O solo queda 1 jugador activo.

### ¿Cómo funciona el all-in?

Si un jugador apuesta todas sus fichas, va all-in automáticamente. El máximo de apuesta para otros se limita al stack del all-in.

### ¿Puedo cambiar las constantes del juego?

Sí, en `GAME_CONSTANTS` en `game-state.types.ts`. Asegúrate de mantener la consistencia en backend y frontend.

---

**Última actualización:** Diciembre 2025  
**Versión:** 1.0.0  
**Autor:** Luca Ignacio Monteleone

