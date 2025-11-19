import { Component, DestroyRef, inject } from '@angular/core';
import { JoinFormComponent } from '../../../../shared/components/join-form/join-form.component';
import { Router } from '@angular/router';
import { GameService } from '../../../../core/services/game.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [JoinFormComponent],
  templateUrl: './home-page.component.html',
  styleUrl: './home-page.component.scss',
})
export class HomePageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly gameService = inject(GameService);

  constructor() {
    // Redirigir a game cuando se conecte
    this.gameService.state$
      .pipe(
        filter((state) => state !== null),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.router.navigate(['/game']);
      });
  }

  onJoin(name: string): void {
    this.gameService.connect(name);
  }
}

