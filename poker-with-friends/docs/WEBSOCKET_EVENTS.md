# 📡 Eventos WebSocket - Especificación Oficial

## 📋 Índice

1. [Arquitectura General](#arquitectura-general)
2. [Mensajes Cliente → Servidor](#mensajes-cliente--servidor)
3. [Mensajes Servidor → Cliente](#mensajes-servidor--cliente)
4. [Flujo de Comunicación](#flujo-de-comunicación)
5. [Manejo de Errores](#manejo-de-errores)

---

## 🏗️ Arquitectura General

### Principio de Diseño

**El servidor SIEMPRE envía el estado completo** mediante el evento `state`.  
NO hay eventos individuales como `PLAYER_JOINED`, `BET_PLACED`, etc.

**Ventajas:**
- ✅ Sincronización garantizada
- ✅ Lógica simplificada
- ✅ Menos mensajes (más eficiente)
- ✅ Estado siempre consistente

**Desventaja:**
- ⚠️ El frontend debe comparar estados para detectar cambios

---

## 📤 Mensajes Cliente → Servidor

### Formato General

```typescript
interface ClientMessage {
  type: string;
  payload?: unknown;
}
```

### 1. `join`

**Descripción:** Unirse a la mesa.

**Payload:**
```typescript
{
  name: string; // Nombre del jugador (máx 32 caracteres)
}
```

**Validaciones:**
- Nombre no puede estar vacío
- Nombre único (case-insensitive)
- Mesa no puede estar completa (máx 4 jugadores)

**Respuesta Exitosa:**
```json
{
  "type": "joined",
  "payload": {
    "player": { /* PlayerState */ }
  }
}
```

**Respuesta de Error:**
```json
{
  "type": "error",
  "payload": {
    "message": "La mesa está completa."
  }
}
```

---

### 2. `action`

**Descripción:** Realizar una acción (fold, check, call, raise).

**Payload:**
```typescript
{
  type: 'fold' | 'check' | 'call' | 'raise';
  amount?: number; // Requerido solo para 'raise' (apuesta objetivo total)
}
```

**Ejemplos:**
```json
// Fold
{ "type": "action", "payload": { "type": "fold" } }

// Check
{ "type": "action", "payload": { "type": "check" } }

// Call
{ "type": "action", "payload": { "type": "call" } }

// Raise a $100
{ "type": "action", "payload": { "type": "raise", "amount": 100 } }
```

**Validaciones:**
- Jugador debe estar conectado
- Debe ser el turno del jugador
- Jugador no debe estar folded
- Jugador no debe estar all-in
- `raise.amount` debe ser >= `currentBet + minRaise`
- `raise.amount` debe ser <= `maxBetForPlayer`

**Respuesta:**
- No hay respuesta directa
- El servidor envía `state` con el nuevo estado
- Si hay error, envía `error`

---

### 3. `declare-winners`

**Descripción:** Declarar ganadores manualmente (después del river).

**Payload:**
```typescript
{
  winnerIds: string[];      // Array de IDs de jugadores ganadores
  description?: string;     // Descripción opcional (ej: "Escalera real")
}
```

**Validaciones:**
- `status` debe ser `'awaiting-winner'`
- `winnerIds` no puede estar vacío
- Todos los IDs deben ser contendientes válidos

**Respuesta:**
- No hay respuesta directa
- El servidor envía `state` con los ganadores asignados

---

### 4. `admin:reset`

**Descripción:** Resetear la mesa (solo administradores).

**Payload:**
```typescript
{
  token: string; // Token de administración
}
```

**Validaciones:**
- Token debe coincidir con `ADMIN_RESET_TOKEN`

**Respuesta Exitosa:**
```json
{
  "type": "ack",
  "payload": {
    "message": "Mesa reiniciada."
  }
}
```

**Acción:**
- Cierra todas las conexiones
- Resetea todos los jugadores
- Limpia el estado de la mesa
- Envía `reset` a todos los clientes

---

### 5. `start`

**Descripción:** Solicitar iniciar una nueva mano (si está en waiting).

**Payload:**
```typescript
{} // Vacío
```

**Validaciones:**
- `phase` debe ser `'waiting'`
- Debe haber al menos 2 jugadores con fichas

**Respuesta:**
- No hay respuesta directa
- El servidor programa `startHand()` después de 1.5 segundos

---

## 📥 Mensajes Servidor → Cliente

### Formato General

```typescript
interface ServerMessage {
  type: string;
  payload?: unknown;
}
```

---

### 1. `welcome`

**Cuándo:** Al abrir la conexión WebSocket.

**Payload:**
```typescript
{
  message: string;        // "Bienvenido al servidor de Poker With Friends"
  state: TableState;      // Estado completo de la mesa
}
```

**Uso en Frontend:**
```typescript
case 'welcome':
  const payload = message.payload as WelcomePayload;
  this.stateSubject.next(payload.state);
  break;
```

---

### 2. `joined`

**Cuándo:** Después de un `join` exitoso.

**Payload:**
```typescript
{
  player: PlayerState;    // Estado del jugador que se unió
}
```

**Uso en Frontend:**
```typescript
case 'joined':
  const payload = message.payload as JoinResponsePayload;
  this.meSubject.next(payload.player);
  // También recibirá 'state' con el estado actualizado
  break;
```

---

### 3. `state`

**Cuándo:** Después de CUALQUIER cambio en el estado del juego.

**Payload:**
```typescript
TableState;  // Estado completo de la mesa
```

**Eventos que disparan `state`:**
- Jugador se une (`join`)
- Jugador se desconecta
- Nueva mano inicia (`startHand`)
- Jugador realiza acción (`action`)
- Ronda avanza (`advancePhase`)
- Se declaran ganadores (`declare-winners`)
- Timeout de jugador
- Reset administrativo

**Uso en Frontend:**
```typescript
case 'state':
  const newState = message.payload as TableState;
  const oldState = this.stateSubject.value;
  
  // Actualizar estado
  this.stateSubject.next(newState);
  
  // Detectar cambios (opcional)
  if (oldState) {
    this.detectChanges(oldState, newState);
  }
  
  // Sincronizar jugador local
  this.syncLocalPlayer(newState);
  break;
```

---

### 4. `error`

**Cuándo:** Cualquier error del servidor.

**Payload:**
```typescript
{
  message: string;  // Mensaje de error descriptivo
}
```

**Ejemplos de errores:**
```json
{ "type": "error", "payload": { "message": "No es tu turno" } }
{ "type": "error", "payload": { "message": "La subida mínima es hasta $80" } }
{ "type": "error", "payload": { "message": "Debes unirte primero" } }
{ "type": "error", "payload": { "message": "Formato inválido" } }
```

**Uso en Frontend:**
```typescript
case 'error':
  const payload = message.payload as ErrorPayload;
  this.errorsSubject.next(payload.message);
  break;
```

---

### 5. `ack`

**Cuándo:** Confirmación de acción administrativa.

**Payload:**
```typescript
{
  message: string;  // Mensaje de confirmación
}
```

**Ejemplo:**
```json
{
  "type": "ack",
  "payload": {
    "message": "Mesa reiniciada."
  }
}
```

---

### 6. `reset`

**Cuándo:** Reset forzado de la mesa (administrativo).

**Payload:**
```typescript
{} // Vacío
```

**Acción en Frontend:**
- Cerrar conexión WebSocket
- Limpiar estado local
- Redirigir a página de inicio

---

## 🔄 Flujo de Comunicación

### Conexión Inicial

```
Cliente                          Servidor
  |                                |
  |---- WebSocket Connect -------->|
  |                                |
  |<------- welcome --------------|
  |   (con estado actual)          |
  |                                |
```

### Unirse a la Mesa

```
Cliente                          Servidor
  |                                |
  |---- join { name } ------------>|
  |                                |
  |<------- joined ----------------|
  |   (confirmación)               |
  |                                |
  |<------- state -----------------|
  |   (estado actualizado)         |
  |                                |
```

### Realizar Acción

```
Cliente                          Servidor
  |                                |
  |---- action { type, amount } -->|
  |                                |
  |     [Validación]               |
  |     [Procesar acción]          |
  |     [Avanzar turno]            |
  |                                |
  |<------- state -----------------|
  |   (estado actualizado)         |
  |                                |
```

### Declarar Ganadores

```
Cliente                          Servidor
  |                                |
  |---- declare-winners { ... } -->|
  |                                |
  |     [Validación]               |
  |     [Repartir pozo]            |
  |     [Preparar nueva mano]      |
  |                                |
  |<------- state -----------------|
  |   (con winners asignados)      |
  |                                |
```

---

## ⚠️ Manejo de Errores

### Errores de Conexión

```typescript
// Frontend
socket.addEventListener('error', () => {
  this.errorsSubject.next('Error de conexión');
});

socket.addEventListener('close', () => {
  this.statusSubject.next('disconnected');
  // Intentar reconectar después de 3 segundos
  this.scheduleReconnect();
});
```

### Errores de Validación

Todos los errores de validación se envían como:
```json
{
  "type": "error",
  "payload": {
    "message": "Descripción del error"
  }
}
```

**Ejemplos:**
- `"No es tu turno"`
- `"Ya te retiraste"`
- `"No puedes pasar, hay una apuesta vigente"`
- `"La subida mínima es hasta $80"`
- `"Debes unirte primero"`
- `"Formato inválido"`

### Mensajes Malformados

Si el servidor recibe un mensaje inválido:
```json
{
  "type": "error",
  "payload": {
    "message": "Formato inválido."
  }
}
```

Si el tipo de mensaje no existe:
```json
{
  "type": "error",
  "payload": {
    "message": "Tipo de mensaje no soportado."
  }
}
```

---

## 📊 Tabla de Eventos

| Evento | Dirección | Trigger | Respuesta |
|--------|-----------|---------|-----------|
| `join` | C→S | Usuario ingresa nombre | `joined` + `state` |
| `action` | C→S | Usuario realiza acción | `state` (o `error`) |
| `declare-winners` | C→S | Usuario selecciona ganadores | `state` (o `error`) |
| `admin:reset` | C→S | Admin resetea mesa | `ack` + `reset` (broadcast) |
| `start` | C→S | Solicitar nueva mano | `state` (después de iniciar) |
| `welcome` | S→C | Conexión establecida | - |
| `joined` | S→C | Join exitoso | - |
| `state` | S→C | Cualquier cambio | - |
| `error` | S→C | Cualquier error | - |
| `ack` | S→C | Confirmación admin | - |
| `reset` | S→C | Reset forzado | - |

---

## 🔍 Detección de Cambios en Frontend

Como el servidor solo envía `state`, el frontend debe comparar:

```typescript
function detectChanges(oldState: TableState, newState: TableState) {
  // Cambio de fase
  if (oldState.phase !== newState.phase) {
    console.log(`Fase cambió: ${oldState.phase} → ${newState.phase}`);
  }
  
  // Cambio de turno
  if (oldState.currentPlayerId !== newState.currentPlayerId) {
    console.log(`Turno cambió: ${oldState.currentPlayerId} → ${newState.currentPlayerId}`);
  }
  
  // Cambio de pozo
  if (oldState.pot !== newState.pot) {
    console.log(`Pozo cambió: $${oldState.pot} → $${newState.pot}`);
  }
  
  // Jugador nuevo
  if (newState.players.length > oldState.players.length) {
    console.log('Nuevo jugador unido');
  }
  
  // Acción de jugador
  newState.players.forEach((player, index) => {
    const oldPlayer = oldState.players[index];
    if (oldPlayer && oldPlayer.lastAction !== player.lastAction) {
      console.log(`${player.name}: ${player.lastAction}`);
    }
  });
}
```

---

**Última actualización:** Diciembre 2024  
**Versión:** 1.0.0

