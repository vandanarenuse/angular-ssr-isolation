import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.css',
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a routerLink="/" class="brand">
          <svg
            class="brand-icon"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 2L4 5.5V11.5C4 16.5 7.4 21 12 22.5C16.6 21 20 16.5 20 11.5V5.5L12 2Z"
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
            />
            <path
              d="M9.5 12L11.2 13.7L14.8 10"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span class="brand-title">Angular SSR Isolation</span>
        </a>

        <nav class="nav" aria-label="Workbench navigation">
          <a
            routerLink="/"
            fragment="overview"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: true }"
          >
            Overview
          </a>
          <a routerLink="/" fragment="scenarios">Test Scenarios</a>
          <a routerLink="/" fragment="history">Execution History</a>
          <a routerLink="/profile" routerLinkActive="active">
            SSR Profile Target
          </a>
        </nav>

        <span class="env-indicator">DEMO ENV</span>
      </div>
    </header>
    <div class="shell-content">
      <router-outlet />
    </div>
  `,
})
export class App {}
