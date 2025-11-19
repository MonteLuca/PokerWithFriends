import { WebSocketServer } from 'ws';
import { v4 as uuid } from 'uuid';
import {
  placeBlind,
  call,
  check,
  raise as raiseLogic,
  calculateMaxBet,
  nextActiveSeat as nextActiveSeatPure,
  playersThatMustAct,
  isRoundComplete,
  getNextPlayer,
  advanceRound,
  resetBetsForRound,
  canCheck,
  canCall,
  canRaise,
  validateAction,
  distributePot,
  calculatePot,
  determineDealer,
  determineBlinds,
} from './game-logic.js';

const PORT = process.env.PORT || 8081;
const MAX_PLAYERS = 4;
const MIN_PLAYERS_TO_START = 2;
const STARTING_STACK = 2000;
const SMALL_BLIND = 20;
const BIG_BLIND = 40;
const ACTION_TIME_MS = 30_000;
const SHOWDOWN_DELAY_MS = 8_000;
const ADMIN_RESET_TOKEN = process.env.ADMIN_RESET_TOKEN || 'local-reset';

class PokerTable {
  constructor(server) {
    this.server = server;
    this.players = Array.from({ length: MAX_PLAYERS }, () => null);
    this.connectionToPlayer = new Map();
    this.actionTimer = null;
    this.nextHandTimer = null;
    this.winnerSelection = null;
    this.resetHandState();
  }

  resetHandState() {
    this.pot = 0;
    this.phase = 'waiting';
    this.status = 'waiting';
    this.smallBlindSeat = null;
    this.bigBlindSeat = null;
    this.currentPlayerSeat = null;
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
    this.actionDeadline = null;
    this.lastWinners = null;
    this.winnerSelection = null;
  }

  forceReset() {
    console.log('[RESET] Iniciando reinicio completo de la mesa...');
    
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }
    if (this.nextHandTimer) {
      clearTimeout(this.nextHandTimer);
      this.nextHandTimer = null;
    }

    const clients = Array.from(this.server.clients);
    const clientCount = clients.length;
    const playersBefore = this.players.filter(p => p !== null).length;
    
    if (clientCount > 0 || playersBefore > 0) {
      console.log(`[RESET] Cerrando ${clientCount} conexiones activas y limpiando ${playersBefore} jugadores...`);
    }
    
    clients.forEach((client) => {
      try {
        if (client.readyState === client.OPEN) {
          client.send(JSON.stringify({ 
            type: 'reset', 
            payload: { message: 'La mesa ha sido reiniciada por el administrador.' } 
          }));
        }
        client.close(1000, 'reset');
      } catch (error) {
        // ignore
      }
    });

    this.players = Array.from({ length: MAX_PLAYERS }, () => null);
    this.connectionToPlayer.clear();
    this.resetHandState();
    
    console.log(`[RESET] Mesa reiniciada completamente. Jugadores: 0, Conexiones: 0`);
  }

  addPlayer(connection, name) {
    const seatIndex = this.players.findIndex((seat) => seat === null);
    if (seatIndex === -1) {
      return { error: 'La mesa está completa.' };
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      return { error: 'El nombre es obligatorio.' };
    }
    const duplicate = this.players.find((seat) => seat && seat.name.toLowerCase() === trimmedName.toLowerCase());
    if (duplicate) {
      return { error: 'Ya existe un jugador con ese nombre.' };
    }

    const player = {
      id: uuid(),
      name: trimmedName.slice(0, 32),
      seatIndex,
      chips: STARTING_STACK,
      folded: false,
      allIn: false,
      bet: 0,
      hasActed: false,
      lastAction: '',
      connection,
    };

    this.players[seatIndex] = player;
    this.connectionToPlayer.set(connection, player.id);
    this.emitEvent('PLAYER_JOINED', { playerId: player.id, playerName: player.name, seatIndex: player.seatIndex });
    this.broadcastState();
    this.scheduleNextHand();
    return { player };
  }

  removeConnection(connection) {
    const playerId = this.connectionToPlayer.get(connection);
    this.connectionToPlayer.delete(connection);
    if (!playerId) {
      return;
    }
    const seatIndex = this.players.findIndex((seat) => seat && seat.id === playerId);
    if (seatIndex === -1) {
      return;
    }
    const player = this.players[seatIndex];
    const wasCurrent = this.currentPlayerSeat === seatIndex;
    if (this.phase !== 'waiting' && player && !player.folded) {
      this.handleAction(player.id, { type: 'fold' }, true);
    }
    this.players[seatIndex] = null;
    this.emitEvent('PLAYER_LEFT', { playerId, playerName: player?.name });
    if (wasCurrent) {
      this.advanceTurn();
    }
    this.broadcastState();
    this.scheduleNextHand();
  }

  scheduleNextHand() {
    if (this.phase !== 'waiting') {
      return;
    }
    if (this.nextHandTimer) {
      clearTimeout(this.nextHandTimer);
      this.nextHandTimer = null;
    }
    const readyPlayers = this.players.filter((player) => player && player.chips > 0);
    if (readyPlayers.length >= MIN_PLAYERS_TO_START) {
      this.nextHandTimer = setTimeout(() => {
        this.nextHandTimer = null;
        this.startHand();
      }, 1500);
    }
  }

  startHand() {
    if (this.phase !== 'waiting') {
      return;
    }
    const eligible = this.players.filter((player) => player && player.chips > 0);
    if (eligible.length < MIN_PLAYERS_TO_START) {
      return;
    }

    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }

    this.pot = 0;
    this.phase = 'preflop';
    this.status = 'in-progress';
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
    this.actionDeadline = null;
    this.lastWinners = null;

    const previousDealer = this.dealerSeat;
    this.dealerSeat = determineDealer(this.players, this.dealerSeat);
    
    if (previousDealer !== this.dealerSeat) {
      console.log(`[DEALER] Rotado de asiento ${previousDealer} a ${this.dealerSeat}`);
    }
    
    const blinds = determineBlinds(this.dealerSeat, this.players);
    this.smallBlindSeat = blinds.smallBlind;
    this.bigBlindSeat = blinds.bigBlind;

    this.players.forEach((player) => {
      if (!player) {
        return;
      }
      player.folded = false;
      player.allIn = false;
      player.bet = 0;
      player.hasActed = false;
      player.lastAction = '';
    });

    this.placeSmallBlind();
    this.placeBigBlind();

    this.currentBet = BIG_BLIND;
    this.minRaise = BIG_BLIND;
    this.currentPlayerSeat = nextActiveSeatPure(this.bigBlindSeat, this.players, 1);
    
    this.emitEvent('HAND_STARTED', { phase: this.phase, dealerSeat: this.dealerSeat, smallBlindSeat: this.smallBlindSeat, bigBlindSeat: this.bigBlindSeat });
    this.emitEvent('ROUND_STARTED', { phase: this.phase, currentBet: this.currentBet });
    this.scheduleActionTimer();
    this.broadcastState();
  }

  placeSmallBlind() {
    const player = this.players[this.smallBlindSeat];
    if (!player) {
      return;
    }
    const result = placeBlind(player, SMALL_BLIND);
    if (!result.success) {
      return;
    }
    player.chips = result.newChips;
    player.bet = result.newBet;
    this.pot += result.potContribution;
    player.lastAction = 'Ciega pequeña';
    player.allIn = result.isAllIn;
    this.emitEvent('BET_PLACED', { playerId: player.id, amount: result.potContribution, type: 'smallBlind' });
  }

  placeBigBlind() {
    const player = this.players[this.bigBlindSeat];
    if (!player) {
      return;
    }
    const result = placeBlind(player, BIG_BLIND);
    if (!result.success) {
      return;
    }
    player.chips = result.newChips;
    player.bet = result.newBet;
    this.pot += result.potContribution;
    player.lastAction = 'Ciega grande';
    player.allIn = result.isAllIn;
    this.emitEvent('BET_PLACED', { playerId: player.id, amount: result.potContribution, type: 'bigBlind' });
    this.emitEvent('POT_UPDATED', { pot: this.pot });
  }

  scheduleActionTimer() {
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
    }
    const player = this.getCurrentPlayer();
    if (!player) {
      this.actionDeadline = null;
      return;
    }
    this.actionDeadline = Date.now() + ACTION_TIME_MS;
    this.actionTimer = setTimeout(() => {
      this.actionTimer = null;
      this.handleTimeout(player.id);
    }, ACTION_TIME_MS);
  }

  handleTimeout(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player || player.folded || player.chips === 0) {
      this.advanceTurn();
      return;
    }
    if (player.bet === this.currentBet) {
      this.handleAction(player.id, { type: 'check' }, true);
    } else {
      this.handleAction(player.id, { type: 'fold' }, true);
    }
  }

  getCurrentPlayer() {
    if (this.currentPlayerSeat === null) {
      return null;
    }
    return this.players[this.currentPlayerSeat];
  }

  getPlayerById(id) {
    return this.players.find((player) => player && player.id === id) ?? null;
  }

  nextSeat(seatIndex) {
    let seat = seatIndex;
    do {
      seat = (seat + 1) % MAX_PLAYERS;
    } while (!this.players[seat]);
    return seat;
  }

  maxBetForPlayer(player) {
    const opponents = this.players.filter((p) => p && !p.folded && p.id !== player.id);
    return calculateMaxBet(player, opponents);
  }

  handleAction(playerId, payload, fromTimer = false) {
    const player = this.getPlayerById(playerId);
    if (!player) {
      return;
    }
    if (this.phase === 'waiting' || this.status !== 'in-progress') {
      if (!fromTimer) {
        this.sendError(playerId, 'El juego no está en curso.');
      }
      return;
    }
    if (!fromTimer && (!this.getCurrentPlayer() || this.getCurrentPlayer().id !== playerId)) {
      this.sendError(playerId, 'No es tu turno.');
      return;
    }
    if (player.folded || player.allIn) {
      if (!fromTimer) {
        this.sendError(playerId, player.folded ? 'Ya te retiraste.' : 'Ya estás all-in.');
      }
      return;
    }

    // Validar acción usando función pura
    const gameState = this.buildState();
    const validation = validateAction(player, payload, gameState);
    
    if (!validation.success) {
      if (!fromTimer) {
        this.sendError(playerId, validation.error || 'Acción inválida.');
      }
      return;
    }

    const action = payload.type;
    let actionEvent = null;
    let actionData = null;

    switch (action) {
      case 'fold':
        this.fold(playerId);
        actionEvent = 'FOLD_MADE';
        actionData = { playerId, playerName: player.name };
        break;
      case 'check': {
        this.check(playerId);
        actionEvent = 'CHECK_MADE';
        actionData = { playerId, playerName: player.name };
        break;
      }
      case 'call': {
        const result = this.call(playerId);
        if (result) {
          actionEvent = 'CALL_MADE';
          actionData = { playerId, playerName: player.name, amount: result.contribution, isAllIn: result.isAllIn };
          if (result.isAllIn) {
            this.emitEvent('ALLIN_MADE', { playerId, playerName: player.name, amount: player.bet + result.contribution });
          }
        }
        break;
      }
      case 'raise': {
        const result = this.raise(playerId, payload.amount);
        if (result) {
          actionEvent = 'RAISE_MADE';
          actionData = { playerId, playerName: player.name, amount: result.newBet, raiseAmount: result.raiseAmount, isAllIn: result.isAllIn };
          if (result.isAllIn) {
            this.emitEvent('ALLIN_MADE', { playerId, playerName: player.name, amount: result.newBet });
          }
        }
        break;
      }
      case 'allIn': {
        const result = this.allIn(playerId);
        if (result) {
          if (result.isAllIn) {
            actionEvent = 'ALLIN_MADE';
            actionData = { playerId, playerName: player.name, amount: result.newBet || (player.bet + player.chips) };
            this.emitEvent('ALLIN_MADE', actionData);
            this.emitEvent('PLAYER_ACTION', { playerId, action: 'allIn', ...actionData });
            this.emitEvent('POT_UPDATED', { pot: this.pot });
          } else {
            actionEvent = 'CALL_MADE';
            actionData = { playerId, playerName: player.name, amount: result.contribution, isAllIn: false };
          }
        }
        break;
      }
      default:
        return;
    }

    if (actionEvent) {
      this.emitEvent('PLAYER_ACTION', { playerId, action: action.type, ...actionData });
      this.emitEvent(actionEvent, actionData);
      this.emitEvent('POT_UPDATED', { pot: this.pot });
    }

    this.advanceTurn();
  }

  fold(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player) {
      return;
    }
    player.folded = true;
    player.lastAction = 'Se retiró';
  }

  check(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player) {
      return;
    }
    player.lastAction = 'Pasó';
    player.hasActed = true;
  }

  call(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player) {
      return null;
    }
    const result = call(player, this.currentBet);
    if (!result.success) {
      return null;
    }
    
    player.chips = result.newChips;
    player.bet = result.newBet;
    this.pot += result.potContribution;
    player.allIn = result.isAllIn;
    player.hasActed = true;
    
    if (result.isAllIn) {
      player.lastAction = 'All-in';
    } else {
      player.lastAction = 'Pagó';
    }
    
    return { contribution: result.potContribution, isAllIn: result.isAllIn };
  }

  bet(playerId, amount) {
    return this.raise(playerId, amount);
  }

  raise(playerId, amount) {
    const player = this.getPlayerById(playerId);
    if (!player || !amount) {
      return null;
    }
    
    const opponents = this.players.filter((p) => p && p.id !== player.id);
    const maxBet = calculateMaxBet(player, opponents);
    const previousBet = player.bet;
    const result = raiseLogic(player, amount, this.currentBet, this.minRaise, maxBet);
    
    if (!result.success) {
      return null;
    }
    
    const raiseAmount = result.newBet - previousBet;
    player.chips = result.newChips;
    player.bet = result.newBet;
    this.pot += result.potContribution;
    player.allIn = result.isAllIn;
    player.hasActed = true;
    this.minRaise = result.newMinRaise;
    this.currentBet = player.bet;
    player.lastAction = result.isAllIn ? 'All-in' : `Subió a ${player.bet}`;
    this.resetPlayersActedExcept(playerId);
    
    return { newBet: result.newBet, raiseAmount, isAllIn: result.isAllIn };
  }

  allIn(playerId) {
    const player = this.getPlayerById(playerId);
    if (!player || player.chips <= 0) {
      return null;
    }
    
    if (player.bet === this.currentBet) {
      return null;
    }
    
    const toCall = this.currentBet - player.bet;
    if (toCall >= player.chips) {
      return this.call(playerId);
    } else {
      const total = player.bet + player.chips;
      return this.raise(playerId, total);
    }
  }

  resetPlayersActedExcept(playerId) {
    this.players.forEach((p) => {
      if (!p || p.id === playerId) {
        return;
      }
      if (!p.folded && !p.allIn) {
        p.hasActed = false;
      }
    });
  }

  advanceTurn() {
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }

    const activePlayers = this.players.filter((player) => player && !player.folded);
    if (activePlayers.length <= 1) {
      const winner = activePlayers[0];
      if (winner) {
        this.awardPot([winner], 'Todos los demás se retiraron');
      } else {
        this.awardPot([], 'Sin contendientes');
      }
      return;
    }

    const activeNotAllIn = activePlayers.filter((p) => !p.allIn);
    if (activeNotAllIn.length === 0) {
      console.log('[TURN] Todos los jugadores activos están all-in, avanzando al showdown');
      this.advancePhase();
      return;
    }

    if (isRoundComplete(this.players, this.currentBet)) {
      console.log('[TURN] Ronda completa, avanzando fase');
      this.advancePhase();
      return;
    }

    if (this.currentPlayerSeat === null) {
      this.currentPlayerSeat = this.dealerSeat;
    }

    const previousPlayerId = this.currentPlayerSeat !== null ? this.players[this.currentPlayerSeat]?.id : null;
    const previousPlayerName = this.currentPlayerSeat !== null ? this.players[this.currentPlayerSeat]?.name : null;
    
    const nextSeat = getNextPlayer(this.currentPlayerSeat, this.players, this.currentBet);
    
    if (nextSeat === null) {
      console.log('[TURN] No hay más jugadores que deban actuar, avanzando fase');
      this.advancePhase();
      return;
    }

    this.currentPlayerSeat = nextSeat;
    const newPlayerId = this.players[this.currentPlayerSeat]?.id;
    const newPlayerName = this.players[this.currentPlayerSeat]?.name;

    if (previousPlayerId === newPlayerId) {
      console.log(`[TURN] ADVERTENCIA: El mismo jugador (${newPlayerName}) está actuando de nuevo!`);
      console.log(`[TURN] Asiento: ${nextSeat}, bet: ${this.players[nextSeat]?.bet}, currentBet: ${this.currentBet}, hasActed: ${this.players[nextSeat]?.hasActed}`);
    } else {
      console.log(`[TURN] Turno cambiado: ${previousPlayerName} -> ${newPlayerName}`);
    }

    if (previousPlayerId !== newPlayerId) {
      this.emitEvent('TURN_CHANGED', { 
        previousPlayerId, 
        currentPlayerId: newPlayerId,
        currentPlayerName: newPlayerName
      });
    }

    this.scheduleActionTimer();
    this.broadcastState();
  }

  getNextActivePlayer() {
    if (this.currentPlayerSeat === null) {
      return null;
    }
    const nextSeat = getNextPlayer(this.currentPlayerSeat, this.players, this.currentBet);
    return nextSeat !== null ? this.players[nextSeat] : null;
  }

  advancePhase() {
    this.players = resetBetsForRound(this.players);
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;

    const oldPhase = this.phase;
    this.phase = advanceRound(this.phase);

    if (this.phase === 'showdown') {
      this.prepareWinnerSelection();
      return;
    }

    this.currentPlayerSeat = nextActiveSeatPure(this.dealerSeat, this.players, 1);
    
    this.emitEvent('ROUND_STARTED', { phase: this.phase, previousPhase: oldPhase, currentBet: this.currentBet });
    this.scheduleActionTimer();
    this.broadcastState();
  }

  startRound(phase) {
    this.phase = phase;
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
    this.currentPlayerSeat = nextActiveSeatPure(this.dealerSeat, this.players, 1);
    this.emitEvent('ROUND_STARTED', { phase: this.phase, currentBet: this.currentBet });
    this.scheduleActionTimer();
    this.broadcastState();
  }

  resetBets() {
    this.players = resetBetsForRound(this.players);
    this.currentBet = 0;
    this.minRaise = BIG_BLIND;
  }

  nextActiveSeat(fromSeat) {
    return nextActiveSeatPure(fromSeat, this.players, true);
  }

  prepareWinnerSelection() {
    const contenders = this.players.filter((player) => player && !player.folded);
    if (contenders.length === 0) {
      this.lastWinners = [];
      this.winnerSelection = null;
      this.status = 'showdown';
      this.pot = 0;
      this.broadcastState();
      this.finishHand();
      return;
    }

    this.currentPlayerSeat = null;
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }
    this.actionDeadline = null;
    this.status = 'awaiting-winner';
    this.winnerSelection = {
      required: true,
      contenders: contenders.map((player) => ({
        id: player.id,
        name: player.name,
        chips: player.chips,
        seatIndex: player.seatIndex,
      })),
    };
    this.broadcastState();
  }

  declareWinners(requesterId, winnerIds, description) {
    if (this.status !== 'awaiting-winner' || !this.winnerSelection?.required) {
      this.sendError(requesterId, 'No se está esperando la selección de un ganador.');
      return;
    }
    if (!Array.isArray(winnerIds) || winnerIds.length === 0) {
      this.sendError(requesterId, 'Debes elegir al menos un jugador ganador.');
      return;
    }

    const uniqueWinnerIds = [...new Set(winnerIds.map((id) => String(id)))];
    const contenders = new Set(this.winnerSelection.contenders.map((contender) => contender.id));
    const invalid = uniqueWinnerIds.find((id) => !contenders.has(id));
    if (invalid) {
      this.sendError(requesterId, 'Alguno de los jugadores seleccionados no participa en la mano.');
      return;
    }

    const winners = uniqueWinnerIds
      .map((id) => this.getPlayerById(id))
      .filter((player) => player && !player.folded);

    if (winners.length === 0) {
      this.sendError(requesterId, 'No hay jugadores válidos para asignar el pozo.');
      return;
    }

    const label =
      typeof description === 'string' && description.trim().length > 0
        ? description.trim()
        : winners.length > 1
          ? 'Pozo dividido (manual)'
          : 'Ganador manual';

    this.awardPot(winners, label);
  }

  awardPot(winners, description) {
    if (!winners || winners.length === 0) {
      this.lastWinners = [];
      this.winnerSelection = null;
      this.pot = 0;
      this.status = 'showdown';
      this.actionDeadline = null;
      this.emitEvent('HAND_ENDED', { winners: [], pot: 0 });
      this.broadcastState();
      this.finishHand();
      return;
    }

    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }

    this.winnerSelection = null;

    const potFromCurrentBets = calculatePot(this.players);
    const totalPot = this.pot + potFromCurrentBets;
    
    console.log(`[POT] Distribuyendo pozo total: ${totalPot} (acumulado: ${this.pot}, apuestas actuales: ${potFromCurrentBets})`);

    const winnerInfo = distributePot(winners, totalPot);

    winners.forEach((winner, index) => {
      const prize = winnerInfo[index]?.amount || 0;
      const chipsBefore = winner.chips;
      winner.chips += prize;
      console.log(`[POT] ${winner.name}: ${chipsBefore} + ${prize} = ${winner.chips}`);
      winner.lastAction = `Ganó ${prize}`;
    });

    this.lastWinners = winnerInfo.map((info) => ({
      ...info,
      description,
    }));

    this.pot = 0;
    this.status = 'showdown';
    this.actionDeadline = null;
    
    this.emitEvent('WINNERS_SELECTED', { winners: this.lastWinners, description });
    this.emitEvent('HAND_ENDED', { winners: this.lastWinners, pot: totalPot });
    this.broadcastState();
    this.finishHand();
  }

  setWinners(winnerIds) {
    const winners = winnerIds
      .map((id) => this.getPlayerById(id))
      .filter((player) => player && !player.folded);
    
    if (winners.length === 0) {
      return;
    }
    
    this.awardPot(winners, 'Ganador manual');
  }

  distributePot(winners, description) {
    this.awardPot(winners, description);
  }

  finishHand() {
    if (this.actionTimer) {
      clearTimeout(this.actionTimer);
      this.actionTimer = null;
    }
    if (this.nextHandTimer) {
      clearTimeout(this.nextHandTimer);
      this.nextHandTimer = null;
    }
    this.nextHandTimer = setTimeout(() => {
      this.resetHandState();
      this.broadcastState();
      this.scheduleNextHand();
    }, SHOWDOWN_DELAY_MS);
  }

  sendError(playerId, message) {
    const player = this.getPlayerById(playerId);
    if (!player) {
      return;
    }
    try {
      const errorMessage = { type: 'ERROR', payload: { message, playerId } };
      player.connection.send(JSON.stringify({ type: 'error', payload: { message } }));
      this.emitEvent('ERROR', { playerId, message });
    } catch (error) {
      // ignore
    }
  }

  emitEvent(eventType, payload) {
    const message = {
      type: eventType,
      payload: {
        ...payload,
        timestamp: Date.now(),
        newState: this.buildState(),
      },
    };
    
    // Enviar evento a todos los clientes conectados
    this.server.clients.forEach((client) => {
      if (client.readyState === client.OPEN) {
        try {
          client.send(JSON.stringify(message));
        } catch (error) {
          // ignore
        }
      }
    });
  }

  buildState(forPlayerId = null) {
    const availableSeats = this.players.reduce((acc, player, index) => {
      if (!player) {
        acc.push(index);
      }
      return acc;
    }, []);

    const players = this.players
      .filter((player) => player)
      .map((player) => ({
        id: player.id,
        name: player.name,
        seatIndex: player.seatIndex,
        chips: player.chips,
        bet: player.bet,
        folded: player.folded,
        allIn: player.allIn,
        isDealer: this.dealerSeat === player.seatIndex,
        isSmallBlind: this.smallBlindSeat === player.seatIndex,
        isBigBlind: this.bigBlindSeat === player.seatIndex,
        isCurrentTurn: this.currentPlayerSeat === player.seatIndex,
        lastAction: player.lastAction,
      }));

    return {
      status: this.status,
      phase: this.phase,
      players,
      pot: this.pot,
      currentBet: this.currentBet,
      minRaise: this.minRaise,
      currentPlayerId: this.currentPlayerSeat !== null ? this.players[this.currentPlayerSeat]?.id ?? null : null,
      actionDeadline: this.actionDeadline,
      dealerSeat: this.dealerSeat,
      smallBlindSeat: this.smallBlindSeat,
      bigBlindSeat: this.bigBlindSeat,
      availableSeats,
      winners: this.lastWinners ?? undefined,
      metadata: {
        maxPlayers: MAX_PLAYERS,
        startingStack: STARTING_STACK,
        smallBlind: SMALL_BLIND,
        bigBlind: BIG_BLIND,
        actionTimeSeconds: ACTION_TIME_MS / 1000,
      },
      winnerSelection: this.winnerSelection,
    };
  }

  sendState(connection) {
    const playerId = this.connectionToPlayer.get(connection) ?? null;
    const state = this.buildState(playerId);
    connection.send(JSON.stringify({ type: 'state', payload: state }));
  }

  broadcastState() {
    this.server.clients.forEach((client) => {
      if (client.readyState === client.OPEN) {
        try {
          this.sendState(client);
          const stateSync = {
            type: 'STATE_SYNC',
            payload: {
              state: this.buildState(this.connectionToPlayer.get(client) ?? null),
              timestamp: Date.now(),
            },
          };
          client.send(JSON.stringify(stateSync));
        } catch (error) {
          // ignore
        }
      }
    });
  }
}

const server = new WebSocketServer({ port: PORT });
const table = new PokerTable(server);

console.log(`Servidor de poker escuchando en ws://localhost:${PORT}`);
console.log('[INIT] Reiniciando mesa al iniciar servidor...');
table.forceReset();
console.log('[INIT] Mesa limpia. Listo para recibir jugadores.');

server.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      ws.send(JSON.stringify({ type: 'error', payload: { message: 'Formato inválido.' } }));
      return;
    }

    if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
      ws.send(JSON.stringify({ type: 'error', payload: { message: 'Mensaje desconocido.' } }));
      return;
    }

    switch (message.type) {
      case 'join': {
        const result = table.addPlayer(ws, message.payload?.name ?? '');
        if (result.error) {
          ws.send(JSON.stringify({ type: 'error', payload: { message: result.error } }));
          return;
        }
        ws.send(JSON.stringify({ type: 'joined', payload: { player: table.buildState(result.player.id).players.find((p) => p.id === result.player.id) } }));
        table.broadcastState();
        break;
      }
      case 'action': {
        const playerId = table.connectionToPlayer.get(ws);
        if (!playerId) {
          ws.send(JSON.stringify({ type: 'error', payload: { message: 'Debes unirte primero.' } }));
          return;
        }
        table.handleAction(playerId, message.payload || {});
        break;
      }
      case 'declare-winners': {
        const playerId = table.connectionToPlayer.get(ws);
        if (!playerId) {
          ws.send(JSON.stringify({ type: 'error', payload: { message: 'Debes unirte primero.' } }));
          return;
        }
        const winnerIds = Array.isArray(message.payload?.winnerIds) ? message.payload.winnerIds : [];
        const description = typeof message.payload?.description === 'string' ? message.payload.description : undefined;
        table.declareWinners(playerId, winnerIds, description);
        break;
      }
      case 'admin:reset': {
        const token = message.payload?.token ?? '';
        if (token !== ADMIN_RESET_TOKEN) {
          ws.send(JSON.stringify({ type: 'error', payload: { message: 'Token inválido para reiniciar la mesa.' } }));
          return;
        }
        table.forceReset();
        ws.send(JSON.stringify({ type: 'ack', payload: { message: 'Mesa reiniciada.' } }));
        break;
      }
      case 'start':
        table.scheduleNextHand();
        break;
      default:
        ws.send(JSON.stringify({ type: 'error', payload: { message: 'Tipo de mensaje no soportado.' } }));
    }
  });

  ws.on('close', () => {
    table.removeConnection(ws);
  });

  ws.send(
    JSON.stringify({
      type: 'welcome',
      payload: {
        message: 'Bienvenido al servidor de Poker With Friends',
        state: table.buildState(null),
      },
    }),
  );
});


