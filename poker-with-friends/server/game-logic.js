const MAX_PLAYERS = 4;
const BIG_BLIND = 40;

function placeBlind(player, amount) {
  if (!player || player.chips <= 0) {
    return {
      success: false,
      error: 'El jugador no tiene fichas',
      newChips: player?.chips ?? 0,
      newBet: player?.bet ?? 0,
      potContribution: 0,
      isAllIn: false,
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
    isAllIn,
  };
}

/**
 * Calcula el resultado de un call
 * @param {Object} player - Jugador
 * @param {number} currentBet - Apuesta actual
 * @returns {Object} Resultado del call
 */
function call(player, currentBet) {
  const toCall = currentBet - player.bet;

  if (toCall <= 0) {
    return {
      success: true,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false,
    };
  }

  // Si no tiene fichas
  if (player.chips <= 0) {
    return {
      success: false,
      error: 'No tienes fichas para pagar',
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false,
    };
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
    isAllIn,
  };
}

/**
 * Valida si un check es válido
 * @param {Object} player - Jugador
 * @param {number} currentBet - Apuesta actual
 * @returns {Object} Resultado de la validación
 */
function check(player, currentBet) {
  if (player.bet !== currentBet) {
    return {
      success: false,
      error: 'No puedes pasar, hay una apuesta vigente',
    };
  }

  return { success: true };
}

/**
 * Calcula el resultado de un raise
 * @param {Object} player - Jugador
 * @param {number} targetAmount - Apuesta objetivo total
 * @param {number} currentBet - Apuesta actual
 * @param {number} minRaise - Subida mínima
 * @param {number} maxBet - Apuesta máxima permitida
 * @returns {Object} Resultado del raise
 */
function raise(player, targetAmount, currentBet, minRaise, maxBet) {
  const minTotal = currentBet + minRaise;
  if (targetAmount < minTotal) {
    return {
      success: false,
      error: `La subida mínima es hasta $${minTotal}`,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false,
    };
  }

  if (targetAmount > maxBet) {
    return {
      success: false,
      error: `No puedes apostar más que $${maxBet}`,
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false,
    };
  }

  // Si no tiene fichas
  if (player.chips <= 0) {
    return {
      success: false,
      error: 'No tienes fichas para subir',
      newChips: player.chips,
      newBet: player.bet,
      potContribution: 0,
      isAllIn: false,
    };
  }

  const raiseAmount = targetAmount - player.bet;
  const contribution = Math.min(raiseAmount, player.chips);
  const newChips = player.chips - contribution;
  const newBet = player.bet + contribution;
  const isAllIn = newChips === 0;
  const newMinRaise = Math.max(raiseAmount, BIG_BLIND);

  return {
    success: true,
    newChips,
    newBet,
    potContribution: contribution,
    isAllIn,
    newMinRaise,
  };
}

/**
 * Calcula la apuesta máxima permitida para un jugador
 * @param {Object} player - Jugador
 * @param {Array} opponents - Oponentes
 * @returns {number} Apuesta máxima
 */
function calculateMaxBet(player, opponents) {
  if (opponents.length === 0) {
    return player.bet + player.chips;
  }

  const activeOpponents = opponents.filter((o) => o && !o.folded);
  if (activeOpponents.length === 0) {
    return player.bet + player.chips;
  }

  const opponentCap = Math.min(...activeOpponents.map((o) => o.bet + o.chips));
  return Math.min(player.bet + player.chips, opponentCap);
}

// ============================================================================
// FUNCIONES DE TURNOS
// ============================================================================

/**
 * Encuentra el siguiente asiento activo
 * @param {number} fromSeat - Asiento de inicio
 * @param {Array} players - Array de jugadores
 * @param {boolean} skipFolded - Si debe saltar jugadores fold
 * @returns {number} Siguiente asiento activo
 */
function nextActiveSeat(fromSeat, players, skipFolded = true) {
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

  return fromSeat;
}

/**
 * Obtiene los jugadores que aún deben actuar
 * @param {Array} players - Array de jugadores
 * @param {number} currentBet - Apuesta actual
 * @returns {Array} Jugadores que deben actuar
 */
function playersThatMustAct(players, currentBet) {
  return players.filter(
    (p) =>
      p &&
      !p.folded &&
      !p.allIn &&
      (p.bet !== currentBet || !p.hasActed)
  );
}

/**
 * Determina si una ronda está completa
 * @param {Array} players - Array de jugadores
 * @param {number} currentBet - Apuesta actual
 * @returns {boolean} Si la ronda está completa
 */
function isRoundComplete(players, currentBet) {
  const activePlayers = players.filter((p) => p && !p.folded);
  if (activePlayers.length <= 1) {
    return true;
  }

  const mustAct = playersThatMustAct(players, currentBet);
  return mustAct.length === 0;
}

/**
 * Obtiene el siguiente jugador que debe actuar
 * @param {number} currentSeat - Asiento actual
 * @param {Array} players - Array de jugadores
 * @param {number} currentBet - Apuesta actual
 * @returns {number|null} Siguiente asiento o null si no hay más
 */
function getNextPlayer(currentSeat, players, currentBet) {
  const mustAct = playersThatMustAct(players, currentBet);

  if (mustAct.length === 0) {
    return null;
  }

  let nextSeat = currentSeat;
  const startSeat = currentSeat;

  do {
    nextSeat = (nextSeat + 1) % MAX_PLAYERS;
    const candidate = players[nextSeat];

    if (
      candidate &&
      !candidate.folded &&
      !candidate.allIn &&
      candidate.chips > 0 &&
      (candidate.bet !== currentBet || !candidate.hasActed)
    ) {
      return nextSeat;
    }
  } while (nextSeat !== startSeat);

  return null;
}

// ============================================================================
// FUNCIONES DE RONDAS
// ============================================================================

/**
 * Avanza a la siguiente fase
 * @param {string} currentPhase - Fase actual
 * @returns {string} Nueva fase
 */
function advanceRound(currentPhase) {
  switch (currentPhase) {
    case 'preflop':
      return 'flop';
    case 'flop':
      return 'turn';
    case 'turn':
      return 'river';
    case 'river':
      return 'showdown';
    default:
      return currentPhase;
  }
}

/**
 * Resetea las apuestas para una nueva ronda
 * @param {Array} players - Array de jugadores
 * @returns {Array} Jugadores con apuestas reseteadas
 */
function resetBetsForRound(players) {
  return players.map((player) => {
    if (!player) return player;

    const newPlayer = { ...player };
    newPlayer.bet = 0;
    newPlayer.hasActed = false;

    if (!['Ciega pequeña', 'Ciega grande'].includes(player.lastAction || '')) {
      newPlayer.lastAction = '';
    }

    return newPlayer;
  });
}

// ============================================================================
// FUNCIONES DE VALIDACIÓN
// ============================================================================

/**
 * Valida si un jugador puede hacer check
 * @param {Object} player - Jugador
 * @param {number} currentBet - Apuesta actual
 * @returns {boolean} Si puede hacer check
 */
function canCheck(player, currentBet) {
  return player.bet === currentBet;
}

/**
 * Valida si un jugador puede hacer call
 * @param {Object} player - Jugador
 * @param {number} currentBet - Apuesta actual
 * @returns {boolean} Si puede hacer call
 */
function canCall(player, currentBet) {
  const toCall = currentBet - player.bet;
  return toCall > 0 && player.chips > 0;
}

/**
 * Valida si un jugador puede hacer raise
 * @param {Object} player - Jugador
 * @param {number} currentBet - Apuesta actual
 * @param {number} minRaise - Subida mínima
 * @param {number} maxBet - Apuesta máxima
 * @returns {boolean} Si puede hacer raise
 */
function canRaise(player, currentBet, minRaise, maxBet) {
  if (player.chips <= 0) {
    return false;
  }

  const minTotal = currentBet + minRaise;
  return maxBet >= minTotal;
}

/**
 * Valida una acción completa
 * @param {Object} player - Jugador
 * @param {Object} action - Acción a validar
 * @param {Object} gameState - Estado del juego
 * @returns {Object} Resultado de la validación
 */
function validateAction(player, action, gameState) {
  // Validaciones generales
  if (gameState.status !== 'in-progress') {
      return { success: false, error: 'El juego no está en curso' };
    }

  if (gameState.currentPlayerId !== player.id) {
    return { success: false, error: 'No es tu turno' };
  }

  if (player.folded) {
    return { success: false, error: 'Ya te retiraste' };
  }

  if (player.allIn) {
    return { success: false, error: 'Ya estás all-in' };
  }

  switch (action.type) {
    case 'fold':
      return { success: true };

    case 'check':
      return check(player, gameState.currentBet);

    case 'call':
      if (!canCall(player, gameState.currentBet)) {
        return { success: false, error: 'No puedes pagar' };
      }
      return { success: true };

    case 'raise':
      if (!action.amount) {
        return { success: false, error: 'Debes especificar el monto' };
      }

      const opponents = gameState.players.filter((p) => p.id !== player.id);
      const maxBet = calculateMaxBet(player, opponents);

      return raise(
        player,
        action.amount,
        gameState.currentBet,
        gameState.minRaise,
        maxBet
      );

    default:
      return { success: false, error: 'Acción desconocida' };
  }
}

// ============================================================================
// FUNCIONES DE POZO
// ============================================================================

/**
 * Distribuye el pozo entre los ganadores
 * @param {Array} winners - Array de ganadores
 * @param {number} pot - Pozo total
 * @returns {Array} Información de ganadores con montos
 */
function distributePot(winners, pot) {
  if (winners.length === 0) {
    return [];
  }

  const share = Math.floor(pot / winners.length);
  const remainder = pot % winners.length;

  return winners.map((winner, index) => ({
    playerId: winner.id,
    name: winner.name,
    amount: share + (index === 0 ? remainder : 0),
    description: winners.length > 1 ? 'Pozo dividido' : 'Ganador',
  }));
}

/**
 * Calcula el pozo total sumando todas las apuestas
 * @param {Array} players - Array de jugadores
 * @returns {number} Pozo total
 */
function calculatePot(players) {
  return players
    .filter((p) => p)
    .reduce((total, player) => total + player.bet, 0);
}

// ============================================================================
// FUNCIONES DE INICIO DE MANO
// ============================================================================

/**
 * Determina el nuevo dealer
 * @param {Array} players - Array de jugadores
 * @param {number|null} currentDealerSeat - Asiento del dealer actual
 * @returns {number} Nuevo asiento del dealer
 */
function determineDealer(players, currentDealerSeat) {
  const activePlayers = players.filter((p) => p && p.chips > 0);
  const occupiedSeats = activePlayers.map((p) => p.seatIndex).sort((a, b) => a - b);

  if (currentDealerSeat === null) {
    return occupiedSeats[0];
  }

  const currentIndex = occupiedSeats.indexOf(currentDealerSeat);
  if (currentIndex === -1) {
    return occupiedSeats[0];
  }

  const nextIndex = (currentIndex + 1) % occupiedSeats.length;
  return occupiedSeats[nextIndex];
}

/**
 * Determina los asientos de las ciegas
 * @param {number} dealerSeat - Asiento del dealer
 * @param {Array} players - Array de jugadores
 * @returns {Object} Asientos de small blind y big blind
 */
function determineBlinds(dealerSeat, players) {
  const smallBlind = nextActiveSeat(dealerSeat, players, 1);
  const bigBlind = nextActiveSeat(smallBlind, players, 1);

  return { smallBlind, bigBlind };
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  // Apuestas
  placeBlind,
  call,
  check,
  raise,
  calculateMaxBet,

  // Turnos
  nextActiveSeat,
  playersThatMustAct,
  isRoundComplete,
  getNextPlayer,

  // Rondas
  advanceRound,
  resetBetsForRound,

  // Validaciones
  canCheck,
  canCall,
  canRaise,
  validateAction,

  // Pozo
  distributePot,
  calculatePot,

  // Inicio de mano
  determineDealer,
  determineBlinds,
};

