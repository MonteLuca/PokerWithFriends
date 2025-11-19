import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { GameService } from '../../../../core/services/game.service';
import { PlayerState, TableState } from '../../../../core/models/types';
import { ChipOption, CHIP_DENOMINATIONS } from '../../../../core/models/chip.model';
import { MessagesComponent } from '../../../../shared/components/messages/messages.component';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-game-page',
  standalone: true,
  imports: [CommonModule, MessagesComponent],
  templateUrl: './game-page.component.html',
  styleUrl: './game-page.component.scss',
})
export class GamePageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly gameService = inject(GameService);
  private readonly router = inject(Router);

  readonly seats = [0, 1, 2, 3];
  readonly chips: ChipOption[] = CHIP_DENOMINATIONS;

  state: WritableSignal<TableState | null> = signal<TableState | null>(null);
  me: WritableSignal<PlayerState | null> = signal<PlayerState | null>(null);
  status: WritableSignal<'idle' | 'connecting' | 'connected' | 'disconnected'> = signal('idle');
  timeLeft: WritableSignal<number> = signal(0);
  targetBet: WritableSignal<number> = signal(0);
  selectedChips: WritableSignal<number[]> = signal([]);
  manualWinners: WritableSignal<string[]> = signal([]);
  winnerNote: WritableSignal<string> = signal('');
  private timerHandle: ReturnType<typeof setInterval> | null = null;

  messages: string[] = [];

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }
    });
  }

  ngOnInit(): void {
    this.gameService.state$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((table) => {
      this.state.set(table);
      this.updateLocalPlayer(table);
      this.updateTimer(table);
      this.syncWinnerSelection(table);
    });

    this.gameService.me$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((player) => {
      this.me.set(player);
      this.resetTargetBet();
    });

    this.gameService.status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((status) => {
      this.status.set(status);
    });

    this.gameService.errors$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => {
      this.pushMessage(msg);
    });

    // Redirigir a home si se desconecta
    this.gameService.state$
      .pipe(
        filter((state) => state === null),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.router.navigate(['/']);
      });
  }


  isMyTurn(): boolean {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return false;
    }
    return table.currentPlayerId === player.id && table.status === 'in-progress';
  }

  playerSeatClasses(player: PlayerState): Record<string, boolean> {
    return {
      dealer: player.isDealer,
      'small-blind': player.isSmallBlind,
      'big-blind': player.isBigBlind,
      turn: player.isCurrentTurn,
      folded: player.folded,
      allin: player.allIn,
    };
  }

  playerAt(seatIndex: number): PlayerState | undefined {
    return this.state()?.players.find((player) => player.seatIndex === seatIndex);
  }

  callAmount(): number {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return 0;
    }
    return Math.max(0, table.currentBet - player.bet);
  }

  maxBet(): number {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return 0;
    }
    const opponents = table.players.filter((opponent) => opponent.id !== player.id && !opponent.folded);
    if (opponents.length === 0) {
      return player.bet + player.chips;
    }
    const opponentCap = Math.min(...opponents.map((opponent) => opponent.bet + opponent.chips));
    return Math.min(player.bet + player.chips, opponentCap);
  }

  minRaiseTarget(): number {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return 0;
    }
    return Math.min(this.maxBet(), table.currentBet + table.minRaise);
  }

  canCheck(): boolean {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return false;
    }
    return table.currentBet === player.bet;
  }

  canCall(): boolean {
    const player = this.me();
    return this.callAmount() > 0 && !!player && player.chips > 0;
  }

  canRaise(): boolean {
    const table = this.state();
    const player = this.me();
    if (!table || !player) {
      return false;
    }
    if (player.chips <= 0) {
      return false;
    }
    if (this.minRaiseTarget() <= table.currentBet) {
      return false;
    }
    return true;
  }

  canAllIn(): boolean {
    const player = this.me();
    if (!player) {
      return false;
    }
    // Solo se puede hacer all-in si tiene chips disponibles y no está all-in ya
    return player.chips > 0 && !player.allIn && !player.folded;
  }

  allInAmount(): number {
    const player = this.me();
    if (!player) {
      return 0;
    }
    // All-in muestra solo los chips disponibles (no el total con la apuesta actual)
    return player.chips;
  }

  getPhaseLabel(phase: string): string {
    const labels: Record<string, string> = {
      'preflop': 'Pre-Flop',
      'flop': 'Flop',
      'turn': 'Turn',
      'river': 'River',
      'showdown': 'Showdown',
      'waiting': 'Esperando...'
    };
    return labels[phase] || phase;
  }

  addChip(chip: ChipOption): void {
    if (!this.isMyTurn()) {
      return;
    }
    
    const player = this.me();
    if (!player) {
      return;
    }
    
    // Calcular cuánto puede apostar realmente (considerando su saldo disponible)
    // El target bet es la apuesta TOTAL (bet actual + fichas seleccionadas)
    // Los chips disponibles son los que tiene sin usar
    const availableChips = player.chips; // Chips disponibles sin usar
    const currentBet = player.bet; // Apuesta actual ya realizada
    const chipsSelected = this.chipsTotal(); // Fichas adicionales seleccionadas
    const currentTotalBet = currentBet + chipsSelected; // Apuesta total actual
    
    // No permitir agregar más fichas de las que tiene disponibles
    if (chipsSelected + chip.value > availableChips) {
      // Ya alcanzó el máximo de fichas disponibles
      return;
    }
    
    // Calcular el nuevo target total respetando los límites del juego
    const max = this.maxBet(); // Máximo técnico del juego
    const minRaise = this.minRaiseTarget(); // Mínimo para subir
    const newTotalSelected = chipsSelected + chip.value;
    const newTotalBet = currentBet + newTotalSelected;
    
    // Asegurar que cumple con el mínimo de raise
    const finalTargetBet = Math.max(newTotalBet, Math.min(minRaise, max));
    
    // Limitar al máximo disponible (chips + bet actual)
    const maxPossible = currentBet + availableChips;
    const finalTarget = Math.min(finalTargetBet, Math.min(max, maxPossible));
    
    // Actualizar fichas seleccionadas y target bet
    const actualChipsNeeded = finalTarget - currentBet;
    this.targetBet.set(finalTarget);
    
    // Ajustar las fichas seleccionadas si superamos el límite
    if (actualChipsNeeded <= availableChips) {
      this.selectedChips.set([...this.selectedChips(), chip.value]);
    }
  }

  resetChips(): void {
    this.selectedChips.set([]);
    this.resetTargetBet();
  }

  performFold(): void {
    this.gameService.fold();
    this.resetChips();
  }

  performCheck(): void {
    this.gameService.check();
    this.resetChips();
  }

  performCall(): void {
    this.gameService.call();
    this.resetChips();
  }

  performRaise(): void {
    const target = this.targetBet();
    if (!this.canRaise() || target <= 0) {
      return;
    }
    this.gameService.raise(target);
    this.resetChips();
  }

  performAllIn(): void {
    if (!this.canAllIn()) {
      return;
    }
    this.gameService.allIn();
    this.resetChips();
  }

  trackBySeat(_: number, player: PlayerState): string {
    return player.id;
  }

  handMessage(): string | null {
    const table = this.state();
    if (!table || !table.winners || table.winners.length === 0) {
      return null;
    }
    const parts = table.winners.map((winner) => `${winner.name} (${winner.description}) +$${winner.amount}`);
    return parts.join(' | ');
  }

  chipsTotal(): number {
    return this.selectedChips().reduce((acc, val) => acc + val, 0);
  }

  waitingPlayerName(): string {
    const table = this.state();
    if (!table || !table.currentPlayerId) {
      return 'otro jugador';
    }
    return table.players.find((player) => player.id === table.currentPlayerId)?.name ?? 'otro jugador';
  }

  awaitingWinner(): boolean {
    const table = this.state();
    return !!table && table.status === 'awaiting-winner' && !!table.winnerSelection?.required;
  }

  winnerCandidates() {
    return this.state()?.winnerSelection?.contenders ?? [];
  }

  isWinnerSelected(playerId: string): boolean {
    return this.manualWinners().includes(playerId);
  }

  toggleWinner(playerId: string): void {
    if (!this.awaitingWinner()) {
      return;
    }
    const current = this.manualWinners();
    if (current.includes(playerId)) {
      this.manualWinners.set(current.filter((id) => id !== playerId));
    } else {
      this.manualWinners.set([...current, playerId]);
    }
  }

  updateWinnerNote(note: string): void {
    this.winnerNote.set(note.slice(0, 80));
  }

  confirmWinners(): void {
    if (!this.awaitingWinner()) {
      return;
    }
    const selected = this.manualWinners();
    if (selected.length === 0) {
      this.pushMessage('Seleccioná al menos un jugador para adjudicar el pozo.');
      return;
    }
    const note = this.winnerNote().trim();
    this.gameService.declareWinners(selected, note.length > 0 ? note : undefined);
    this.manualWinners.set([]);
    this.winnerNote.set('');
  }

  clearWinnerSelection(): void {
    this.manualWinners.set([]);
    this.winnerNote.set('');
  }

  private syncWinnerSelection(table: TableState | null): void {
    if (!table || table.status !== 'awaiting-winner' || !table.winnerSelection?.required) {
      if (this.manualWinners().length > 0 || this.winnerNote()) {
        this.manualWinners.set([]);
        this.winnerNote.set('');
      }
      return;
    }
    const validIds = new Set(table.winnerSelection.contenders.map((contender) => contender.id));
    const filtered = this.manualWinners().filter((id) => validIds.has(id));
    if (filtered.length !== this.manualWinners().length) {
      this.manualWinners.set(filtered);
    }
  }

  private pushMessage(msg: string): void {
    this.messages = [...this.messages, msg];
    setTimeout(() => {
      this.messages = this.messages.filter((message) => message !== msg);
    }, 4000);
  }

  private updateLocalPlayer(table: TableState | null): void {
    const me = this.me();
    if (!table || !me) {
      return;
    }
    const refreshed = table.players.find((player) => player.id === me.id);
    if (refreshed) {
      this.me.set(refreshed);
    }
    if (!this.isMyTurn()) {
      this.resetChips();
    }
  }

  private resetTargetBet(): void {
    if (!this.isMyTurn()) {
      this.targetBet.set(0);
      this.selectedChips.set([]);
      return;
    }
    const min = this.minRaiseTarget();
    this.targetBet.set(min);
  }

  private updateTimer(table: TableState | null): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
      this.timerHandle = null;
    }
    if (!table || !table.actionDeadline || !this.isMyTurn()) {
      this.timeLeft.set(0);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, table.actionDeadline! - Date.now());
      this.timeLeft.set(Math.ceil(remaining / 1000));
      if (remaining <= 0 && this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }
    };
    update();
    this.timerHandle = setInterval(update, 250);
  }
}
