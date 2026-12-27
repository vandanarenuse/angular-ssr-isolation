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
}
