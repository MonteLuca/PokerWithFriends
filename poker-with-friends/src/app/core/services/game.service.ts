import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { TableState, PlayerState, ServerMessage, JoinResponsePayload, PlayerActionPayload } from '../models/types';

type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected';

@Injectable({
  providedIn: 'root',
})
export class GameService implements OnDestroy {
  private socket: WebSocket | null = null;
  private readonly stateSubject = new BehaviorSubject<TableState | null>(null);
  private readonly meSubject = new BehaviorSubject<PlayerState | null>(null);
  private readonly errorsSubject = new Subject<string>();
  private readonly statusSubject = new BehaviorSubject<ConnectionStatus>('idle');

  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

  readonly state$: Observable<TableState | null> = this.stateSubject.asObservable();
  readonly me$: Observable<PlayerState | null> = this.meSubject.asObservable();
  readonly errors$: Observable<string> = this.errorsSubject.asObservable();
  readonly status$: Observable<ConnectionStatus> = this.statusSubject.asObservable();

  private latestName: string | null = null;
  private readonly websocketUrl = this.resolveWebsocketUrl();

  constructor(private readonly ngZone: NgZone) {}

  connect(name: string): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.close();
    }

    if (!name.trim()) {
      this.errorsSubject.next('El nombre no puede estar vacío.');
      return;
    }

    this.latestName = name.trim();
    this.statusSubject.next('connecting');

    this.ngZone.runOutsideAngular(() => {
      this.socket = new WebSocket(this.websocketUrl);

      this.socket.addEventListener('open', () => {
        this.ngZone.run(() => {
          this.statusSubject.next('connected');
          this.send({ type: 'join', payload: { name: this.latestName } });
        });
      });

      this.socket.addEventListener('message', (event) => {
        this.ngZone.run(() => this.handleMessage(event.data));
      });

      this.socket.addEventListener('close', () => {
        this.ngZone.run(() => {
          this.statusSubject.next('disconnected');
          this.scheduleReconnect();
        });
      });

      this.socket.addEventListener('error', () => {
        this.ngZone.run(() => {
          this.errorsSubject.next('Ocurrió un problema con la conexión.');
        });
      });
    });
  }

  fold(): void {
    this.sendAction({ type: 'fold' });
  }

  check(): void {
    this.sendAction({ type: 'check' });
  }

  call(): void {
    this.sendAction({ type: 'call' });
  }

  raise(amount: number): void {
    this.sendAction({ type: 'raise', amount });
  }

  allIn(): void {
    // All-in se envía como un raise con el monto total disponible
    const currentState = this.stateSubject.value;
    const me = this.meSubject.value;
    if (!currentState || !me) {
      this.errorsSubject.next('No se puede hacer all-in sin información del jugador.');
      return;
    }
    // Calcular monto total disponible (bet actual + chips disponibles)
    const maxBet = me.bet + me.chips;
    this.sendAction({ type: 'allIn' });
  }

  declareWinners(winnerIds: string[], description?: string): void {
    if (!this.ensureConnected()) {
      return;
    }
    this.send({ type: 'declare-winners', payload: { winnerIds, description } });
  }

  requestNewHand(): void {
    if (!this.ensureConnected()) {
      return;
    }
    this.send({ type: 'start' });
  }

  ngOnDestroy(): void {
    if (this.socket) {
      this.socket.close();
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
    }
  }

  private resolveWebsocketUrl(): string {
    const origin = (window as Window | undefined)?.location?.origin ?? 'http://localhost:4200';
    const wsUrl = origin.replace(/^http/, 'ws');
    const parsed = new URL(wsUrl);
    parsed.port = parsed.port || '4200';
    parsed.hostname = parsed.hostname || 'localhost';
    parsed.port = '8081';
    parsed.pathname = '';
    return parsed.toString();
  }

  private send(message: ServerMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.errorsSubject.next('No hay conexión activa con el servidor.');
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  private sendAction(payload: PlayerActionPayload): void {
    if (!this.ensureConnected()) {
      return;
    }
    this.send({ type: 'action', payload });
  }

  private handleMessage(data: unknown): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(String(data));
    } catch {
      this.errorsSubject.next('Respuesta del servidor no reconocida.');
      return;
    }

    if (!parsed || typeof parsed !== 'object' || typeof (parsed as { type?: unknown }).type !== 'string') {
      this.errorsSubject.next('Respuesta del servidor no reconocida.');
      return;
    }

    const message = parsed as ServerMessage<string, unknown>;
    switch (message.type) {
      case 'welcome':
        if ((message.payload as { state?: TableState })?.state) {
          this.stateSubject.next((message.payload as { state: TableState }).state);
        }
        break;
      case 'state':
        this.stateSubject.next(message.payload as TableState);
        this.syncLocalPlayer(message.payload as TableState);
        break;
      case 'joined': {
        const payload = message.payload as JoinResponsePayload;
        this.meSubject.next(payload.player);
        break;
      }
      case 'error':
        this.errorsSubject.next((message.payload as { message?: string })?.message ?? 'Error desconocido.');
        break;
      default:
        break;
    }
  }

  private syncLocalPlayer(state: TableState): void {
    const current = this.meSubject.value;
    if (!current) {
      return;
    }
    const refreshed = state.players.find((player) => player.id === current.id);
    if (refreshed) {
      this.meSubject.next(refreshed);
    }
  }

  private ensureConnected(): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.errorsSubject.next('La conexión aún no está lista.');
      return false;
    }
    return true;
  }

  private scheduleReconnect(): void {
    if (!this.latestName) {
      return;
    }
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
    }
    this.reconnectTimeout = setTimeout(() => {
      if (this.latestName) {
        this.ngZone.run(() => this.connect(this.latestName!));
      }
    }, 3000);
  }
}


