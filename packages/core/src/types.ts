export interface SyntheticUser {
  id: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  /** Synthetic private markers that MUST NOT appear in another user's response. */
  canaries: string[];
}

export interface HttpExecutionTarget {
  kind: 'http';
  baseUrl: string;
  timeoutMs?: number;
  redirect?: RequestRedirect;
}

export type RequestHandler = (request: Request) => Promise<Response> | Response;

export interface HandlerExecutionTarget {
  kind: 'handler';
  handler: RequestHandler;
  /** Optional synthetic origin used when constructing Request URLs. Defaults to http://localhost. */
  baseUrl?: string;
}

export type ExecutionTarget = HttpExecutionTarget | HandlerExecutionTarget;

export interface ResponseInspectionContext {
  route: string;
  user: SyntheticUser;
  allUsers: readonly SyntheticUser[];
  response: {
    status: number;
    headers: Headers;
    body: string;
  };
}

export interface IsolationPlugin {
  name: string;
  /** Optional hook to strip framework-specific blocks before generic HTML canary checks. */
  transformBodyForHtmlCheck?(body: string): string;
  inspectResponse(context: ResponseInspectionContext): IsolationFinding[];
}

export interface CacheValidationOptions {
  expectPrivate?: boolean;
  expectedVary?: string[];
  verifyAnonymousFollowUp?: boolean;
}

export interface IsolationSuiteOptions {
  target: ExecutionTarget | string;
  concurrency?: number;
  rounds?: number;
  plugins?: IsolationPlugin[];
}

export interface RunScenarioOptions {
  users: SyntheticUser[];
  cacheCheck?: CacheValidationOptions;
  /** Expected HTTP status code(s). Defaults to `200`. */
  expectedStatus?: number | readonly number[];
}

export type IsolationFindingCode =
  | 'HTML_CANARY_LEAK'
  | 'CACHE_CONTROL_UNSAFE'
  | 'VARY_HEADER_MISSING'
  | 'ANONYMOUS_SHARED_RESPONSE_LEAK'
  | 'UNEXPECTED_HTTP_STATUS'
  | 'HTTP_REQUEST_ERROR'
  | 'PLUGIN_ERROR'
  | (string & {});

export interface IsolationFinding {
  code: IsolationFindingCode;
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
