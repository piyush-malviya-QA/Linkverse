import * as fs from 'fs';

export interface LinkTestResult {
  index: number;
  category: string;
  platform: string;
  originalUrl: string;
  durationMs: number;
  error?: string;
  steps: {
    urlCleaning?: {
      input: string;
      output: string;
      paramsRemoved: number;
    };
    urlResolution?: {
      resolvedUrl: string;
      httpStatus: number;
      isShortened: boolean;
      isAuthGated: boolean;
      status: 'ok' | 'dead' | 'unknown';
    };
    oEmbed?: {
      available: boolean;
      provider?: string;
      title?: string;
      thumbnail?: string;
      author?: string;
    };
    metadata?: {
      title: string;
      description: string;
      imagesCount: number;
      faviconsCount: number;
      author?: string;
    };
    platformDetection?: {
      name: string | null;
      icon: string | null;
    };
    imageValidation?: {
      thumbnailAccepted: boolean;
      thumbnailUrl?: string;
      fallbackUrl: string;
      rejectionReason?: string;
    };
    finalResult?: {
      title: string;
      description: string;
      image?: string;
      favicon: string;
      domain: string;
      platform?: string;
      status: 'ok' | 'dead' | 'unknown';
      errorDetail?: string;
    };
  };
  rawLogs: string;
}

export interface ReportSummary {
  total: number;
  ok: number;
  dead: number;
  unknown: number;
  errors: number;
  avgDurationMs: number;
  totalDurationMs: number;
}

function statusColor(status: string): string {
  switch (status) {
    case 'ok': return '#22c55e';
    case 'dead': return '#ef4444';
    case 'unknown': return '#f59e0b';
    case 'error': return '#8b5cf6';
    case 'auth_gated': return '#d97706';
    case 'bot_blocked': return '#dc2626';
    case 'rate_limited': return '#d97706';
    case 'bad_request': return '#a1a1aa';
    case 'timeout': return '#ea580c';
    case 'connection_failed': return '#dc2626';
    default: return '#6b7280';
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStepRow(label: string, content: string | undefined): string {
  if (content === undefined) return '';
  return `<tr><td class="step-label">${escapeHtml(label)}</td><td>${content}</td></tr>`;
}

function renderValue(value: string | number | boolean | undefined, emptyLabel = '\u2014'): string {
  if (value === undefined || value === null || value === '') {
    return `<span class="empty">${escapeHtml(emptyLabel)}</span>`;
  }
  if (typeof value === 'boolean') {
    return value ? '<span class="bool-true">Yes</span>' : '<span class="bool-false">No</span>';
  }
  return escapeHtml(String(value));
}

function renderLinkSection(result: LinkTestResult): string {
  const status = result.steps.urlResolution?.status ?? (result.error ? 'error' : 'unknown');
  const statusBg = statusColor(status);

  let stepsHtml = '';

  // Step 1: URL Cleaning
  if (result.steps.urlCleaning) {
    const s = result.steps.urlCleaning;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 1: URL Cleaning</td></tr>
      ${renderStepRow('Input', `<code class="url">${escapeHtml(s.input)}</code>`)}
      ${renderStepRow('Cleaned', `<code class="url">${escapeHtml(s.output)}</code>`)}
      ${renderStepRow('Tracking params removed', renderValue(s.paramsRemoved))}
    </table>`;
  }

  // Step 2: URL Resolution
  if (result.steps.urlResolution) {
    const s = result.steps.urlResolution;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 2: URL Resolution</td></tr>
      ${renderStepRow('Resolved URL', `<code class="url">${escapeHtml(s.resolvedUrl)}</code>`)}
      ${renderStepRow('HTTP Status', renderValue(s.httpStatus))}
      ${renderStepRow('Status', `<span class="badge" style="background:${statusBg}">${escapeHtml(s.status)}</span>`)}
      ${renderStepRow('Is Shortened', renderValue(s.isShortened))}
      ${renderStepRow('Auth Gated', renderValue(s.isAuthGated))}
    </table>`;
  }

  // Step 3: oEmbed
  if (result.steps.oEmbed) {
    const s = result.steps.oEmbed;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 3: oEmbed ${s.available ? '<span class="badge" style="background:#22c55e">Found</span>' : '<span class="badge" style="background:#6b7280">Not Available</span>'}</td></tr>
      ${s.available ? `
        ${renderStepRow('Provider', renderValue(s.provider))}
        ${renderStepRow('Title', renderValue(s.title))}
        ${renderStepRow('Thumbnail', s.thumbnail ? `<code class="url">${escapeHtml(s.thumbnail)}</code>` : undefined)}
        ${renderStepRow('Author', renderValue(s.author))}
      ` : '<tr><td colspan="2"><span class="empty">No oEmbed endpoint for this platform</span></td></tr>'}
    </table>`;
  }

  // Step 4: Metadata
  if (result.steps.metadata) {
    const s = result.steps.metadata;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 4: Metadata</td></tr>
      ${renderStepRow('Title', renderValue(s.title))}
      ${renderStepRow('Description', renderValue(s.description))}
      ${renderStepRow('Images', renderValue(s.imagesCount))}
      ${renderStepRow('Favicons', renderValue(s.faviconsCount))}
      ${renderStepRow('Author', renderValue(s.author))}
    </table>`;
  }

  // Step 5: Platform Detection
  if (result.steps.platformDetection) {
    const s = result.steps.platformDetection;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 5: Platform Detection</td></tr>
      ${renderStepRow('Detected Platform', renderValue(s.name))}
      ${renderStepRow('Icon', renderValue(s.icon))}
    </table>`;
  }

  // Step 6: Image Validation
  if (result.steps.imageValidation) {
    const s = result.steps.imageValidation;
    stepsHtml += `<table class="step-table">
      <tr class="step-header"><td colspan="2">Step 6: Image Validation</td></tr>
      ${renderStepRow('Thumbnail Accepted', s.thumbnailAccepted ? '<span class="bool-true">Yes</span>' : '<span class="bool-false">No</span>' + (s.rejectionReason ? ` \u2014 ${escapeHtml(s.rejectionReason)}` : ''))}
      ${s.thumbnailUrl ? renderStepRow('Thumbnail URL', `<code class="url">${escapeHtml(s.thumbnailUrl)}</code>`) : ''}
      ${renderStepRow('Fallback URL', `<code class="url">${escapeHtml(s.fallbackUrl)}</code>`)}
    </table>`;
  }

  // Final Result
  if (result.steps.finalResult) {
    const s = result.steps.finalResult;
    stepsHtml += `<table class="step-table final-result">
      <tr class="step-header"><td colspan="2">Final Result</td></tr>
      ${renderStepRow('Title', renderValue(s.title))}
      ${renderStepRow('Description', renderValue(s.description))}
      ${renderStepRow('Image', s.image ? `<code class="url">${escapeHtml(s.image)}</code>` : undefined)}
      ${renderStepRow('Favicon', `<code class="url">${escapeHtml(s.favicon)}</code>`)}
      ${renderStepRow('Domain', renderValue(s.domain))}
      ${renderStepRow('Platform', renderValue(s.platform))}
      ${renderStepRow('Status', `<span class="badge" style="background:${statusBg}">${escapeHtml(s.status)}</span>`)}
      ${s.errorDetail ? renderStepRow('Error Detail', `<span class="badge" style="background:${statusColor(s.errorDetail)}">${escapeHtml(s.errorDetail)}</span>`) : ''}
    </table>`;
  }

  // Error section
  if (result.error) {
    stepsHtml += `<div class="error-section"><strong>Error:</strong> <pre>${escapeHtml(result.error)}</pre></div>`;
  }

  // Raw logs
  const logsHtml = result.rawLogs
    ? `<details class="raw-logs"><summary>Raw Console Logs</summary><pre>${escapeHtml(result.rawLogs)}</pre></details>`
    : '';

  return `
<div class="link-section" id="link-${result.index}">
  <div class="link-header" onclick="this.parentElement.classList.toggle('expanded')">
    <span class="link-index">#${result.index}</span>
    <span class="link-platform">${escapeHtml(result.platform)}</span>
    <span class="link-category">${escapeHtml(result.category)}</span>
    <span class="badge status-badge" style="background:${statusBg}">${escapeHtml(status)}</span>
    <span class="link-duration">${result.durationMs}ms</span>
    <span class="expand-icon">\u25BC</span>
  </div>
  <div class="link-url"><code>${escapeHtml(result.originalUrl)}</code></div>
  <div class="link-body">
    ${stepsHtml}
    ${logsHtml}
  </div>
</div>`;
}

export function generateReport(results: LinkTestResult[], outputPath: string): void {
  const summary: ReportSummary = {
    total: results.length,
    ok: results.filter(r => r.steps.urlResolution?.status === 'ok').length,
    dead: results.filter(r => r.steps.urlResolution?.status === 'dead').length,
    unknown: results.filter(r => r.steps.urlResolution?.status === 'unknown').length,
    errors: results.filter(r => r.error).length,
    avgDurationMs: Math.round(results.reduce((sum, r) => sum + r.durationMs, 0) / results.length) || 0,
    totalDurationMs: results.reduce((sum, r) => sum + r.durationMs, 0),
  };

  const sections = results.map(r => renderLinkSection(r)).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LinkVerse \u2014 Link Processing Test Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; padding: 20px; }
    h1 { font-size: 24px; margin-bottom: 20px; color: #f8fafc; }
    h2 { font-size: 18px; margin-bottom: 12px; color: #cbd5e1; }

    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 30px; }
    .summary-card { background: #1e293b; border-radius: 8px; padding: 16px; text-align: center; }
    .summary-card .value { font-size: 32px; font-weight: 700; }
    .summary-card .label { font-size: 12px; color: #94a3b8; margin-top: 4px; text-transform: uppercase; letter-spacing: 0.05em; }
    .summary-card.total .value { color: #60a5fa; }
    .summary-card.ok .value { color: #22c55e; }
    .summary-card.dead .value { color: #ef4444; }
    .summary-card.unknown .value { color: #f59e0b; }
    .summary-card.errors .value { color: #8b5cf6; }
    .summary-card.avg .value { color: #a78bfa; font-size: 24px; }

    .link-section { background: #1e293b; border-radius: 8px; margin-bottom: 8px; overflow: hidden; border: 1px solid #334155; }
    .link-header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; cursor: pointer; user-select: none; transition: background 0.15s; }
    .link-header:hover { background: #334155; }
    .link-index { color: #64748b; font-size: 12px; font-weight: 600; min-width: 30px; }
    .link-platform { font-weight: 600; color: #f1f5f9; }
    .link-category { color: #94a3b8; font-size: 13px; }
    .link-duration { color: #64748b; font-size: 12px; margin-left: auto; }
    .expand-icon { color: #64748b; font-size: 10px; transition: transform 0.2s; }
    .link-section.expanded .expand-icon { transform: rotate(180deg); }
    .link-url { padding: 0 16px 8px; }
    .link-url code { color: #94a3b8; font-size: 12px; word-break: break-all; }
    .link-body { display: none; padding: 0 16px 16px; }
    .link-section.expanded .link-body { display: block; }

    .step-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 13px; }
    .step-header td { background: #334155; font-weight: 600; color: #f1f5f9; padding: 8px 12px; }
    .step-label { color: #94a3b8; width: 180px; vertical-align: top; padding: 6px 12px; }
    .step-table td { padding: 6px 12px; border-bottom: 1px solid #1e293b; }
    .step-table td:last-child { color: #e2e8f0; word-break: break-all; }
    .final-result .step-header td { background: #1e3a5f; }

    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; color: #fff; }
    .url { color: #60a5fa; font-size: 12px; }
    .empty { color: #475569; font-style: italic; }
    .bool-true { color: #22c55e; font-weight: 600; }
    .bool-false { color: #ef4444; font-weight: 600; }

    .error-section { background: #451a2a; border: 1px solid #7f1d3d; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
    .error-section pre { color: #fca5a5; font-size: 12px; margin-top: 8px; white-space: pre-wrap; word-break: break-all; }

    .raw-logs { margin-top: 12px; }
    .raw-logs summary { cursor: pointer; color: #64748b; font-size: 13px; padding: 8px 0; }
    .raw-logs pre { background: #0f172a; padding: 12px; border-radius: 6px; font-size: 11px; color: #94a3b8; max-height: 400px; overflow-y: auto; white-space: pre-wrap; word-break: break-all; }

    .controls { margin-bottom: 20px; display: flex; gap: 8px; flex-wrap: wrap; }
    .controls button { background: #334155; color: #e2e8f0; border: 1px solid #475569; padding: 6px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; }
    .controls button:hover { background: #475569; }
    .controls button.active { background: #2563eb; border-color: #3b82f6; }
  </style>
  <script>
    let activeFilter = null;
    function showAll() {
      activeFilter = null;
      document.querySelectorAll('.link-section').forEach(el => el.style.display = '');
      updateFilterButtons();
    }
    function filterByStatus(status) {
      activeFilter = status;
      document.querySelectorAll('.link-section').forEach(el => {
        const badge = el.querySelector('.status-badge');
        const elStatus = badge ? badge.textContent.trim() : '';
        el.style.display = elStatus === status ? '' : 'none';
      });
      updateFilterButtons();
    }
    function updateFilterButtons() {
      document.querySelectorAll('.controls button[data-filter]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.filter === activeFilter);
      });
    }
    function expandAll() { document.querySelectorAll('.link-section').forEach(el => el.classList.add('expanded')); }
    function collapseAll() { document.querySelectorAll('.link-section').forEach(el => el.classList.remove('expanded')); }
  </script>
</head>
<body>
  <h1>LinkVerse \u2014 Link Processing Test Report</h1>

  <div class="controls">
    <button onclick="expandAll()">Expand All</button>
    <button onclick="collapseAll()">Collapse All</button>
    <button onclick="showAll()">Show All</button>
    <button data-filter="ok" onclick="filterByStatus('ok')">Show OK</button>
    <button data-filter="dead" onclick="filterByStatus('dead')">Show Dead</button>
    <button data-filter="unknown" onclick="filterByStatus('unknown')">Show Unknown</button>
  </div>

  <div class="summary">
    <div class="summary-card total"><div class="value">${summary.total}</div><div class="label">Total Links</div></div>
    <div class="summary-card ok"><div class="value">${summary.ok}</div><div class="label">OK</div></div>
    <div class="summary-card dead"><div class="value">${summary.dead}</div><div class="label">Dead</div></div>
    <div class="summary-card unknown"><div class="value">${summary.unknown}</div><div class="label">Unknown</div></div>
    <div class="summary-card errors"><div class="value">${summary.errors}</div><div class="label">Errors</div></div>
    <div class="summary-card avg"><div class="value">${summary.avgDurationMs}ms</div><div class="label">Avg Duration</div></div>
  </div>

  <h2>Per-Link Results (${results.length} links)</h2>

  ${sections}

  <p style="margin-top: 30px; color: #475569; font-size: 12px;">Total processing time: ${(summary.totalDurationMs / 1000).toFixed(1)}s \u00B7 Generated ${new Date().toISOString()}</p>
</body>
</html>`;

  fs.writeFileSync(outputPath, html, 'utf-8');
  console.log(`[generateReport] Report written to ${outputPath}`);
}
