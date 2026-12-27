export interface SyntheticUser {
  id: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  /** Synthetic private markers that MUST NOT appear in another user's response. */
  canaries: string[];
}

export interface CacheValidationOptions {
  expectPrivate?: boolean;
  expectedVary?: string[];
  verifyAnonymousFollowUp?: boolean;
}

export interface IsolationSuiteOptions {
  target: string;
  concurrency?: number;
  rounds?: number;
  timeoutMs?: number;
  inspectTransferState?: boolean;
}

export interface RunScenarioOptions {
  users: SyntheticUser[];
  cacheCheck?: CacheValidationOptions;
}

export interface IsolationFinding {
  code:
    | 'HTML_CANARY_LEAK'
    | 'TRANSFER_STATE_CANARY_LEAK'
    | 'TRANSFER_STATE_MALFORMED'
    | 'CACHE_CONTROL_UNSAFE'
    | 'VARY_HEADER_MISSING'
    | 'ANONYMOUS_SHARED_RESPONSE_LEAK'
    | 'HTTP_REQUEST_ERROR';
  severity: 'error' | 'warning';
  route: string;
  message: string;
  violatedUserBoundary?: string;
  observedInUser: string;
  details?: Record<string, unknown>;
}

export interface UserExecutionSummary {
  userId: string;
  status: 'PASS' | 'FAIL';
  requestsSent: number;
  findingsCount: number;
}

export interface IsolationReport {
  passed: boolean;
  route: string;
  totalRequests: number;
  userResults: UserExecutionSummary[];
  findings: IsolationFinding[];
  disclaimer: string;
}

export interface TransferStateParseResult {
  status: 'ok' | 'not_found' | 'malformed';
  data: Record<string, unknown> | null;
  error?: string;
}
