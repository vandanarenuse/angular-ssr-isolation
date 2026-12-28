export interface TransferStateOptions {
  /** Angular APP_ID used to construct `<script id="${appId}-state">`. Defaults to `'ng'`. */
  appId?: string;
  /** Explicit script element ID override (takes precedence over `appId`). */
  scriptId?: string;
}

export interface TransferStateExtractResult {
  status: 'ok' | 'not_found' | 'malformed';
  scriptId: string;
  data: Record<string, unknown> | null;
  error?: string;
}

export interface AngularTransferStatePluginOptions extends TransferStateOptions {
  /** Check TransferState JSON for cross-user synthetic canaries. Defaults to `true`. */
  checkCanaries?: boolean;
  /** Optional list of Angular APP_IDs when multiple Angular apps share one page. */
  appIds?: readonly string[];
  /** Optional list of explicit script IDs when multiple TransferState scripts exist. */
  scriptIds?: readonly string[];
  /**
   * Optional list of top-level TransferState keys that must exist in each inspected
   * TransferState payload. Emits `TRANSFER_STATE_MISSING` if the script is absent or
   * `TRANSFER_STATE_KEY_MISSING` if a configured key is missing.
   */
  expectedKeys?: readonly string[];
  /**
   * Optional list of TransferState keys known to hold user-specific data.
   * Each present key is inspected for cross-user canary leakage (including when
   * `checkCanaries` is `false`). Presence of a key does not by itself prove isolation.
   */
  userScopedKeys?: readonly string[];
}
