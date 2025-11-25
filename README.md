# 🎰 Poker With Friends

Una aplicación de poker Texas Hold'em en tiempo real para jugar con amigos en la red local. Diseñada para usar cartas físicas mientras el sistema maneja las apuestas, el pozo y la gestión del juego.

![Poker With Friends](./poker-with-friends/docs/screenshots/desktop.jpg)

## 📋 Tabla de Contenidos

- [Características](#-características)
- [Tecnologías](#-tecnologías)
- [Requisitos](#-requisitos)
- [Instalación](#-instalación)
- [Uso](#-uso)
- [Estructura del Proyecto](#-estructura-del-proyecto)
- [Reglas del Juego](#-reglas-del-juego)
- [Arquitectura](#-arquitectura)
- [Desarrollo](#-desarrollo)
- [Contribuir](#-contribuir)
- [Licencia](#-licencia)

## ✨ Características

- ✅ **Juego en tiempo real** - Comunicación WebSocket para acciones instantáneas
- ✅ **Hasta 4 jugadores** - Mesa completa para partidas entre amigos
- ✅ **Sistema de apuestas completo** - Check, Call, Raise, All-in y Fold
- ✅ **Rondas de Texas Hold'em** - Pre-Flop, Flop, Turn, River y Showdown
- ✅ **Rotación automática del dealer** - Sistema justo de rotación
- ✅ **Ciegas obligatorias** - Small Blind ($20) y Big Blind ($40)
- ✅ **Timer de 30 segundos** - Auto-fold si no actúas a tiempo
- ✅ **Selección manual de ganadores** - El host declara quién gana cada mano
- ✅ **Diseño responsive** - Optimizado para PC y móvil
- ✅ **Interfaz moderna** - UI limpia y fácil de usar

## 🛠 Tecnologías

### Frontend
- **Angular 19+** - Framework principal
- **TypeScript** - Lenguaje de programación
- **RxJS** - Programación reactiva
- **SCSS** - Estilos avanzados

### Backend
- **Node.js** - Runtime de JavaScript
- **WebSocket (ws)** - Comunicación en tiempo real
- **ES Modules** - Sistema de módulos moderno

### Herramientas
- **PowerShell** - Scripts de automatización (Windows)
- **npm** - Gestión de paquetes

## 📦 Requisitos

- Node.js 20.17.0 o superior
- npm 10.0.0 o superior
- PowerShell 5.1 o superior (Windows)
- Navegador web moderno (Chrome, Firefox, Edge, Safari)

## 🚀 Instalación

### Clonar el repositorio

```bash
git clone https://github.com/monteluca/poker-with-friends.git
cd poker-with-friends
```

### Instalar dependencias

```bash
# Instalar dependencias del frontend
npm install

# Instalar dependencias del servidor
cd server
npm install
cd ..
```

## 💻 Uso

### Desarrollo

Para iniciar el servidor y el frontend simultáneamente:

```bash
npm run dev:all
```

Este comando:
- Limpia procesos anteriores
- Inicia el servidor WebSocket en `ws://localhost:8081`
- Inicia el frontend en `http://localhost:4200`
- Resetea automáticamente la mesa al iniciar

### Producción

```bash
# Iniciar servidor
cd server
npm start

# En otra terminal, compilar y servir frontend
npm run build
npm run start:http
```

### Acceder desde otros dispositivos

1. Obtén tu dirección IP local:
   ```powershell
   ipconfig
   ```

2. Accede desde cualquier dispositivo en la misma red:
   ```
   http://TU_IP:4200
   ```

## 📁 Estructura del Proyecto

```
poker-with-friends/
├── server/                 # Servidor WebSocket
│   ├── index.js           # Lógica principal del servidor
│   ├── game-logic.js      # Funciones puras de lógica de juego
│   ├── reset-table.js     # Script de reseteo de mesa
│   └── package.json
├── src/
│   ├── app/
│   │   ├── core/          # Módulo core
│   │   │   ├── models/    # Interfaces y tipos TypeScript
│   │   │   └── services/  # Servicios (GameService)
│   │   ├── features/      # Módulos de características
│   │   │   ├── game/      # Componentes del juego
│   │   │   └── home/      # Página de inicio
│   │   └── shared/        # Componentes compartidos
│   │       └── components/
│   └── assets/            # Recursos estáticos
│       └── imgs/          # Imágenes (chips, mesa)
├── scripts/               # Scripts de automatización
│   └── start-dev.ps1     # Script de inicio de desarrollo
├── docs/                  # Documentación
└── package.json
```

## 🎮 Reglas del Juego

### Configuración Inicial

- **Jugadores máximos:** 4
- **Jugadores mínimos para iniciar:** 2
- **Stack inicial:** $2,000 por jugador
- **Small Blind:** $20
- **Big Blind:** $40
- **Tiempo por acción:** 30 segundos

### Flujo del Juego

1. **Pre-Flop**
   - Se colocan las ciegas automáticamente
   - El jugador después del Big Blind actúa primero
   - Ronda de apuestas hasta que todos igualen

2. **Flop, Turn, River**
   - Se revelan cartas comunitarias (físicamente)
   - Nueva ronda de apuestas comenzando desde el dealer

3. **Showdown**
   - El host selecciona los ganadores manualmente
   - El pozo se distribuye automáticamente
   - Se inicia una nueva mano

### Acciones Disponibles

- **Check** - Pasar sin apostar (solo si no hay apuesta activa)
- **Call** - Igualar la apuesta actual
- **Raise** - Subir la apuesta (mínimo: $40 sobre la apuesta actual)
- **All-in** - Apostar todas tus fichas
- **Fold** - Retirarse de la mano

### Rotación del Dealer

El botón de dealer rota automáticamente después de cada mano entre los jugadores activos que tienen fichas.

## 🏗 Arquitectura

### Servidor (Backend)

El servidor usa una arquitectura basada en eventos:

```
WebSocket Server
    ↓
PokerTable (Clase principal)
    ↓
game-logic.js (Funciones puras)
```

**Eventos WebSocket principales:**
- `PLAYER_JOINED` - Jugador se une a la mesa
- `HAND_STARTED` - Nueva mano inicia
- `ROUND_STARTED` - Nueva ronda inicia
- `TURN_CHANGED` - Cambio de turno
- `PLAYER_ACTION` - Acción de jugador
- `POT_UPDATED` - Actualización del pozo
- `HAND_ENDED` - Mano termina
- `WINNERS_SELECTED` - Ganadores seleccionados

### Cliente (Frontend)

Arquitectura basada en componentes Angular:

```
AppComponent (Router)
    ↓
HomePage → GamePage
    ↓
GameService (WebSocket)
    ↓
State Management (RxJS Signals)
```

## 🛠 Desarrollo

### Comandos Disponibles

```bash
# Desarrollo completo (servidor + frontend)
npm run dev:all

# Solo frontend
npm run start:http

# Solo servidor
cd server && npm start

# Resetear mesa
cd server && npm run reset

# Compilar para producción
npm run build
```

### Limpiar Mesa Manualmente

Si necesitas resetear la mesa durante el desarrollo:

```bash
npm run reset:table
```

O desde PowerShell:
```powershell
cd server
npm run reset
```

### Estructura de Código

El código sigue estos principios:

- **Funciones puras** - Toda la lógica de juego está en `game-logic.js`
- **Separación de concerns** - UI, lógica y comunicación separadas
- **TypeScript estricto** - Tipos bien definidos
- **Eventos estandarizados** - Todos los eventos siguen el mismo formato

## 📸 Capturas de Pantalla

<!-- Agrega aquí tus capturas de pantalla -->

### Vista Desktop

![Vista Desktop](./poker-with-friends/docs/screenshots/desktop.jpg)

*Descripción: Vista completa de la mesa en PC*

### Vista Mobile

![Vista Mobile](./poker-with-friends/docs/screenshots/mobile.jpg)

*Descripción: Interfaz optimizada para móvil*

### Pantalla de Inicio

![Pantalla de Inicio](./poker-with-friends/docs/screenshots/home.jpg)

*Descripción: Pantalla para ingresar nombre y unirse*

### Selección de Ganadores

![Selección de Ganadores](./poker-with-friends/docs/screenshots/winners.jpg)

*Descripción: Pantalla para declarar ganadores*

## 🤝 Contribuir

Las contribuciones son bienvenidas. Por favor:

1. Fork el proyecto
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## 📝 Licencia

Este proyecto está bajo la Licencia MIT. Ver el archivo `LICENSE` para más detalles.

## 👨‍💻 Autor

Creado con ❤️ para jugar poker con amigos.

## 🙏 Agradecimientos

- Poker Chips (iOS) - Inspiración para el diseño
- Zynga Poker - Referencia de UX

---

**Nota:** Este proyecto está diseñado para usar cartas físicas. El sistema solo maneja las apuestas y la gestión del juego.
