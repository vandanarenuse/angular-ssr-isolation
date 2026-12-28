import { redactSecret, sanitizeRouteForReport } from './redact.js';
import type { IsolationFinding, IsolationReport } from './types.js';

interface FindingDescriptor {
  title: string;
  remediation: string;
}

const FINDING_CATALOG: Record<string, FindingDescriptor> = {
  HTML_CANARY_LEAK: {
    title: 'Cross-User HTML Canary Leakage',
    remediation:
      'Inspect SSR data handling, shared singletons, module-level state, and per-request response isolation.',
  },
  TRANSFER_STATE_CANARY_LEAK: {
    title: 'Cross-User TransferState Canary Leakage',
    remediation:
      'Ensure Angular TransferState and HttpTransferCache are strictly scoped per request and do not share state across users.',
  },
  TRANSFER_STATE_MALFORMED: {
    title: 'Malformed Angular TransferState Payload',
    remediation:
      'Verify the SSR response emits a single valid JSON object inside <script id="...-state"> without duplicate or truncated tags.',
  },
  TRANSFER_STATE_MISSING: {
    title: 'Missing Angular TransferState Payload',
    remediation:
      'Verify that Angular SSR TransferState is emitted inside <script id="...-state"> on this route, or remove expectedKeys if TransferState is not used.',
  },
  TRANSFER_STATE_KEY_MISSING: {
    title: 'Missing Expected TransferState Key',
    remediation:
      'Verify the expected TransferState key name (including HttpTransferCache key formatting) and ensure the server populates it during SSR.',
  },
  CACHE_CONTROL_UNSAFE: {
    title: 'Unsafe Cache-Control Header',
    remediation:
      'Set Cache-Control to include "private" or "no-store" (without "public" or "s-maxage") on user-specific SSR responses.',
  },
  VARY_HEADER_MISSING: {
    title: 'Missing Required Vary Header',
    remediation:
      'Add the expected request headers (such as Cookie or Authorization) to the HTTP Vary response header.',
  },
  ANONYMOUS_SHARED_RESPONSE_LEAK: {
    title: 'Shared Response Leak to Anonymous Request',
    remediation:
      'Review reverse-proxy/CDN caching, in-memory route caches, and shared server state so authenticated responses are never served to anonymous users.',
  },
  UNEXPECTED_HTTP_STATUS: {
    title: 'Unexpected HTTP Response Status',
    remediation:
      'Check SSR endpoint routing, redirects (use redirect: "manual" on httpTarget if inspecting 3xx), server errors, and configured expectedStatus.',
  },
  HTTP_REQUEST_ERROR: {
    title: 'HTTP Request Execution Error',
    remediation:
      'Verify the target server is reachable, responds within timeoutMs, and handles requests without throwing or aborting.',
  },
  PLUGIN_ERROR: {
    title: 'Isolation Plugin Execution Error',
    remediation:
      'Inspect the failing plugin implementation to ensure inspectResponse and transformBodyForHtmlCheck handle inputs safely and return an array.',
  },
};

const UNKNOWN_FINDING_DESCRIPTOR: FindingDescriptor = {
  title: 'Unrecognized Isolation Finding',
  remediation:
    'Review the finding message and safe details against the plugin or custom check that emitted this code.',
};

const SENSITIVE_DETAIL_KEY_RE =
  /token|secret|cookie|auth|password|api[-_]?key|html|body|payload|raw/i;

const INLINE_SECRET_RE =
  /(?:Bearer\s+[A-Za-z0-9._~+/=-]+|iso_canary_[a-z0-9_-]+_[0-9a-f]+|sid=[^;\s]+)/gi;

function sanitizeDiagnosticText(value: string): string {
  return value
    .replace(/\r?\n/g, ' ')
    .replace(INLINE_SECRET_RE, (match) => redactSecret(match));
}

function formatSafeDetailValue(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    return 'none';
  }
  if (SENSITIVE_DETAIL_KEY_RE.test(key)) {
    return redactSecret(typeof value === 'string' ? value : JSON.stringify(value));
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDiagnosticText(String(item))).join(', ');
  }
  if (typeof value === 'object') {
    return '[REDACTED:object]';
  }
  const str = String(value);
  if (str.startsWith('[REDACTED:')) {
    return str;
  }
  return sanitizeDiagnosticText(str);
}

function formatDetails(details?: Record<string, unknown>): string | null {
  if (!details) {
    return null;
  }
  const entries = Object.entries(details);
  if (entries.length === 0) {
    return null;
  }
  const formatted = entries
    .map(([key, val]) => `${key}=${formatSafeDetailValue(key, val)}`)
    .join(', ');
  return formatted;
}

function formatFinding(finding: IsolationFinding, index: number): string[] {
  const descriptor =
    FINDING_CATALOG[finding.code] ?? UNKNOWN_FINDING_DESCRIPTOR;
  const severity = finding.severity.toUpperCase();
  const safeRoute = sanitizeRouteForReport(finding.route || '/');
  const safeMessage = sanitizeDiagnosticText(finding.message || 'No details provided.');

  const scopeParts = [`observedInUser=${sanitizeDiagnosticText(finding.observedInUser)}`];
  if (finding.violatedUserBoundary) {
    scopeParts.push(
      `violatedUserBoundary=${sanitizeDiagnosticText(finding.violatedUserBoundary)}`,
    );
  }
  scopeParts.push(`route=${safeRoute}`);

  const lines = [
    `${index + 1}. [${severity}] ${finding.code} - ${descriptor.title}`,
    `   Why: ${safeMessage}`,
    `   Scope: ${scopeParts.join(', ')}`,
  ];

  const detailsStr = formatDetails(finding.details);
  if (detailsStr) {
    lines.push(`   Details: ${detailsStr}`);
  }

  lines.push(`   Remediation: ${descriptor.remediation}`);
  return lines;
}

/**
 * Formats a structured IsolationReport into a deterministic, redacted, human-readable diagnostic string.
 * Does not mutate the input report or log to the console.
 */
export function formatIsolationReport(report: IsolationReport): string {
  const lines: string[] = [
    `SSR Isolation Report: ${report.passed ? 'PASS' : 'FAIL'}`,
    `Route: ${sanitizeRouteForReport(report.route || '/')}`,
    `Total Requests: ${report.totalRequests}`,
    '',
    'User Summary:',
  ];

  if (report.userResults.length === 0) {
    lines.push('- (none)');
  } else {
    for (const user of report.userResults) {
      lines.push(
        `- ${sanitizeDiagnosticText(user.userId)}: ${user.status} (requests: ${user.requestsSent}, findings: ${user.findingsCount})`,
      );
    }
  }

  lines.push('');
  lines.push(`Findings (${report.findings.length}):`);

  if (report.findings.length === 0) {
    lines.push('None - no isolation issues detected for the configured scenario.');
  } else {
    report.findings.forEach((finding, idx) => {
      lines.push(...formatFinding(finding, idx));
    });
  }

  if (report.disclaimer) {
    lines.push('');
    lines.push(`Notice: ${sanitizeDiagnosticText(report.disclaimer)}`);
  }

  return lines.join('\n');
}
