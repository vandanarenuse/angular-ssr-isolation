import {
  Component,
  PLATFORM_ID,
  REQUEST,
  TransferState,
  inject,
  makeStateKey,
  signal,
} from '@angular/core';
import { isPlatformServer } from '@angular/common';

export interface DemoProfileState {
  userId: string;
  canary: string;
  mode: string;
}

const PROFILE_STATE_KEY = makeStateKey<DemoProfileState>('demoProfileState');

/**
 * TEST-ONLY INTENTIONAL LEAK STORE.
 * Never use module-level mutable state for user data in production Angular SSR.
 */
let intentionalTestOnlyLeakedCanary: string | null = null;

function resolveSyntheticIdentity(req: Request): {
  userId: string;
  canary: string;
  leakMode: string;
} {
  const auth = req.headers.get('authorization') ?? '';
  const cookie = req.headers.get('cookie') ?? '';
  const headerCanary = req.headers.get('x-demo-canary');
  const leakMode =
    req.headers.get('x-demo-leak-mode') ??
    process.env['DEMO_LEAK_MODE'] ??
    'isolated';

  if (auth.includes('synthetic-token-a') || cookie.includes('sid=synthetic-a')) {
    return {
      userId: 'user-a',
      canary: headerCanary ?? 'synthetic-default-canary-a',
      leakMode,
    };
  }
  if (auth.includes('synthetic-token-b') || cookie.includes('sid=synthetic-b')) {
    return {
      userId: 'user-b',
      canary: headerCanary ?? 'synthetic-default-canary-b',
      leakMode,
    };
  }
  return {
    userId: 'anonymous',
    canary: 'public-guest-view',
    leakMode,
  };
}

@Component({
  selector: 'app-profile',
  standalone: true,
  template: `
    <main class="profile" [attr.data-user]="state().userId">
      <h1>Synthetic SSR Profile</h1>
      <p data-testid="user-id">User: {{ state().userId }}</p>
      <p data-testid="user-canary">Marker: {{ htmlCanary() }}</p>
      <p data-testid="demo-mode">Mode: {{ state().mode }}</p>
    </main>
  `,
})
export class ProfileComponent {
  private readonly transferState = inject(TransferState);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly request = inject(REQUEST, { optional: true });

  protected readonly state = signal<DemoProfileState>({
    userId: 'anonymous',
    canary: 'public-guest-view',
    mode: 'isolated',
  });

  protected readonly htmlCanary = signal<string>('public-guest-view');

  constructor() {
    if (isPlatformServer(this.platformId) && this.request) {
      const { userId, canary, leakMode } = resolveSyntheticIdentity(this.request);

      if (userId === 'user-a' && leakMode !== 'isolated') {
        intentionalTestOnlyLeakedCanary = canary;
      }

      let renderedHtmlCanary = canary;
      let transferredCanary = canary;

      if (userId === 'user-b' && intentionalTestOnlyLeakedCanary) {
        if (leakMode === 'leak-both') {
          renderedHtmlCanary = intentionalTestOnlyLeakedCanary;
          transferredCanary = intentionalTestOnlyLeakedCanary;
        } else if (leakMode === 'leak-transfer-state-only') {
          transferredCanary = intentionalTestOnlyLeakedCanary;
        }
      } else if (
        userId === 'anonymous' &&
        leakMode === 'leak-anonymous' &&
        intentionalTestOnlyLeakedCanary
      ) {
        renderedHtmlCanary = intentionalTestOnlyLeakedCanary;
        transferredCanary = intentionalTestOnlyLeakedCanary;
      }

      const nextState: DemoProfileState = {
        userId,
        canary: transferredCanary,
        mode: leakMode,
      };
      this.state.set(nextState);
      this.htmlCanary.set(renderedHtmlCanary);
      this.transferState.set(PROFILE_STATE_KEY, nextState);
    } else if (!isPlatformServer(this.platformId)) {
      const hydrated = this.transferState.get(PROFILE_STATE_KEY, {
        userId: 'anonymous',
        canary: 'public-guest-view',
        mode: 'isolated',
      });
      this.state.set(hydrated);
      this.htmlCanary.set(hydrated.canary);
    }
  }
}
