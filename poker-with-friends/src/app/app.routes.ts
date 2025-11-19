import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/pages/home-page/home-page.component').then(m => m.HomePageComponent),
  },
  {
    path: 'game',
    loadComponent: () => import('./features/game/pages/game-page/game-page.component').then(m => m.GamePageComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
