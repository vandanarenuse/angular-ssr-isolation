export type DemoScenarioId =
  | 'isolated'
  | 'leak-both'
  | 'leak-transfer-state-only'
  | 'missing-expected-key'
  | 'unexpected-status';

export interface RunScenarioRequest {
  scenarioId: DemoScenarioId;
}

export interface DashboardFinding {
  code: string;
  severity: 'error' | 'warning';
  route: string;
  message: string;
  violatedUserBoundary?: string;
  observedInUser: string;
  details?: Record<string, unknown>;
}

export interface DashboardUserSummary {
  userId: string;
  status: 'PASS' | 'FAIL';
  requestsSent: number;
  findingsCount: number;
}

export interface DashboardIsolationReport {
  passed: boolean;
  route: string;
  totalRequests: number;
  userResults: DashboardUserSummary[];
  findings: DashboardFinding[];
  disclaimer: string;
}

export interface RunScenarioResponse {
  scenarioId: DemoScenarioId;
  title: string;
  description: string;
  syntheticDemo: true;
  report: DashboardIsolationReport;
  formattedReport: string;
}

export interface ScenarioDescriptor {
  id: DemoScenarioId;
  title: string;
  description: string;
  expectedOutcome: 'PASS' | 'FAIL';
  isSimulatedLeak: boolean;
}

export interface ExecutionHistoryEntry {
  id: number;
  scenarioId: DemoScenarioId;
  title: string;
  executedAt: string;
  passed: boolean;
  findingsCount: number;
  response: RunScenarioResponse;
}
