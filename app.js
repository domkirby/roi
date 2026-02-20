/* ============================================================
   PSA Implementation ROI Calculator — app.js
   ============================================================ */

// ── 1. STATE ────────────────────────────────────────────────

let config = null;  // raw config from config.json
let state = {
  inputs: {},
  modules: [],
  processNotes: [],
  assumptions: [],
  rows: [],
  summary: {}
};

let activeTab = 'inputs';
let chart1 = null;
let chart2 = null;
let chartsInitialized = false;

// ── 2. UTILITIES ─────────────────────────────────────────────

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function formatCurrency(n) {
  if (n == null || isNaN(n)) return '—';
  return usd.format(n);
}

function formatPercent(n) {
  if (n == null || isNaN(n)) return '—';
  return (n * 100).toFixed(1) + '%';
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function downloadCSV(rows) {
  const headers = [
    'Module ID', 'Module Name', 'Persona',
    'Self Hours', 'Guided Hours', 'Hourly Cost', 'Billing Rate',
    'Direct Cost (Self)', 'Direct Cost (Guided)',
    'Lost Opp (Self)', 'Lost Opp (Guided)',
    'Total Cost (Self)', 'Total Cost (Guided)', 'Delta'
  ];

  const escape = v => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [headers.map(escape).join(',')];
  for (const r of rows) {
    lines.push([
      r.moduleId, r.moduleName, r.persona,
      r.selfHours, r.guidedHours, r.hourlyCost, r.billingRate,
      r.directCostSelf.toFixed(2), r.directCostGuided.toFixed(2),
      r.lostOppSelf.toFixed(2), r.lostOppGuided.toFixed(2),
      r.totalCostSelf.toFixed(2), r.totalCostGuided.toFixed(2), r.delta.toFixed(2)
    ].map(escape).join(','));
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'roi-calculations.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ── 3. CALCULATIONS ENGINE ───────────────────────────────────

function calculateRow(module, persona) {
  const p = persona.toLowerCase();
  const selfHours   = module.self_hours[p]   ?? 0;
  const guidedHours = module.guided_hours[p] ?? 0;
  const hourlyCost  = state.inputs.hourly_cost[p]  ?? 0;
  const billingRate = state.inputs.billing_rate[p]  ?? 0;
  const contingency = state.inputs.contingency_percent;
  const utilization = state.inputs.assumed_utilization;
  const guidedFee   = module.guided_fee ?? 0;

  const directCostSelf   = selfHours   * hourlyCost * (1 + contingency);
  const directCostGuided = guidedHours * hourlyCost * (1 + contingency)
                         + (guidedFee > 0 ? guidedFee / 4 : 0);

  const lostOppSelf   = selfHours   * billingRate * utilization;
  const lostOppGuided = guidedHours * billingRate * utilization;

  const totalCostSelf   = directCostSelf   + lostOppSelf;
  const totalCostGuided = directCostGuided + lostOppGuided;

  const delta = totalCostSelf - totalCostGuided;

  return {
    moduleId: module.id,
    moduleName: module.name,
    persona,
    selfHours,
    guidedHours,
    hourlyCost,
    billingRate,
    directCostSelf,
    directCostGuided,
    lostOppSelf,
    lostOppGuided,
    totalCostSelf,
    totalCostGuided,
    delta
  };
}

function calculateAll() {
  const personas = config.personas;
  state.rows = [];

  for (const module of state.modules.filter(m => m.enabled !== false)) {
    for (const persona of personas) {
      state.rows.push(calculateRow(module, persona));
    }
  }

  const sumSelf    = state.rows.reduce((a, r) => a + r.totalCostSelf, 0);
  const sumGuided  = state.rows.reduce((a, r) => a + r.totalCostGuided, 0);
  const sumDirSelf = state.rows.reduce((a, r) => a + r.directCostSelf, 0);
  const sumDirGui  = state.rows.reduce((a, r) => a + r.directCostGuided, 0);
  const sumOppSelf = state.rows.reduce((a, r) => a + r.lostOppSelf, 0);
  const sumOppGui  = state.rows.reduce((a, r) => a + r.lostOppGuided, 0);

  const costDifference = sumSelf - sumGuided;
  const roiPercent     = sumGuided === 0 ? null : costDifference / sumGuided;
  const avgRate        = state.inputs.average_billing_rate;
  const paybackHours   = avgRate === 0 ? null : Math.abs(costDifference) / avgRate;

  state.summary = {
    totalCostSelf: sumSelf,
    totalCostGuided: sumGuided,
    totalDirectSelf: sumDirSelf,
    totalDirectGuided: sumDirGui,
    totalLostOppSelf: sumOppSelf,
    totalLostOppGuided: sumOppGui,
    costDifference,
    roiPercent,
    paybackHours,
    projectDuration: state.inputs.project_duration_weeks
  };
}

function getSummaryByModule() {
  const map = {};
  for (const r of state.rows) {
    if (!map[r.moduleId]) map[r.moduleId] = { moduleId: r.moduleId, moduleName: r.moduleName, totalDelta: 0 };
    map[r.moduleId].totalDelta += r.delta;
  }
  return Object.values(map);
}

// ── 4. RENDERERS ─────────────────────────────────────────────

function renderInputs() {
  // Hourly costs
  const hourlyWrap = document.getElementById('hourly-cost-inputs');
  hourlyWrap.innerHTML = '';
  for (const persona of config.personas) {
    const p = persona.toLowerCase();
    const col = document.createElement('div');
    col.innerHTML = `
      <div class="persona-header">${persona}</div>
      <div class="input-group">
        <label>Hourly Cost ($/hr)</label>
        <input type="number" min="0" step="1"
               data-input="hourly_cost.${p}"
               value="${state.inputs.hourly_cost[p]}">
      </div>`;
    hourlyWrap.appendChild(col);
  }

  // Billing rates
  const billingWrap = document.getElementById('billing-rate-inputs');
  billingWrap.innerHTML = '';
  for (const persona of config.personas) {
    const p = persona.toLowerCase();
    const col = document.createElement('div');
    col.innerHTML = `
      <div class="persona-header">${persona}</div>
      <div class="input-group">
        <label>Billing Rate ($/hr)</label>
        <input type="number" min="0" step="1"
               data-input="billing_rate.${p}"
               value="${state.inputs.billing_rate[p]}">
      </div>`;
    billingWrap.appendChild(col);
  }

  // Global settings
  const globalWrap = document.getElementById('global-inputs');
  globalWrap.innerHTML = `
    <div class="input-group">
      <label>Utilisation Rate</label>
      <input type="number" min="0" max="1" step="0.01"
             data-input="assumed_utilization"
             value="${state.inputs.assumed_utilization}">
    </div>
    <div class="input-group">
      <label>Contingency %</label>
      <input type="number" min="0" max="1" step="0.01"
             data-input="contingency_percent"
             value="${state.inputs.contingency_percent}">
    </div>
    <div class="input-group">
      <label>Average Billing Rate ($/hr)</label>
      <input type="number" min="0" step="1"
             data-input="average_billing_rate"
             value="${state.inputs.average_billing_rate}">
    </div>
    <div class="input-group">
      <label>Project Duration (weeks)</label>
      <input type="number" min="1" step="1"
             data-input="project_duration_weeks"
             value="${state.inputs.project_duration_weeks}">
    </div>`;

  // Attach input listeners
  document.querySelectorAll('[data-input]').forEach(el => {
    el.addEventListener('input', handleInputChange);
  });
}

function renderModules() {
  const tbody = document.getElementById('modules-tbody');
  tbody.innerHTML = '';

  for (const mod of state.modules) {
    const tr = document.createElement('tr');
    if (mod.enabled === false) tr.classList.add('module-disabled');
    tr.innerHTML = `
      <td style="text-align:center;">
        <input type="checkbox" class="module-toggle" data-mod="${mod.id}" ${mod.enabled !== false ? 'checked' : ''} title="${mod.enabled !== false ? 'Exclude module' : 'Include module'}">
      </td>
      <td>${mod.id}</td>
      <td contenteditable="true" data-mod="${mod.id}" data-field="name">${mod.name}</td>
      <td contenteditable="true" data-mod="${mod.id}" data-field="notes">${mod.notes}</td>
      <td><input type="number" min="0" step="0.5" value="${mod.self_hours.finance}"   data-mod="${mod.id}" data-persona="finance"   data-type="self_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.self_hours.owner}"    data-mod="${mod.id}" data-persona="owner"    data-type="self_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.self_hours.engineer}" data-mod="${mod.id}" data-persona="engineer" data-type="self_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.self_hours.sales}"    data-mod="${mod.id}" data-persona="sales"    data-type="self_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.guided_hours.finance}"   data-mod="${mod.id}" data-persona="finance"   data-type="guided_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.guided_hours.owner}"    data-mod="${mod.id}" data-persona="owner"    data-type="guided_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.guided_hours.engineer}" data-mod="${mod.id}" data-persona="engineer" data-type="guided_hours"></td>
      <td><input type="number" min="0" step="0.5" value="${mod.guided_hours.sales}"    data-mod="${mod.id}" data-persona="sales"    data-type="guided_hours"></td>
      <td><input type="number" min="0" step="50"  value="${mod.guided_fee}"            data-mod="${mod.id}" data-type="guided_fee"></td>`;
    tbody.appendChild(tr);
  }

  // Editable text cells
  tbody.querySelectorAll('[contenteditable]').forEach(el => {
    el.addEventListener('blur', e => {
      const modId = e.target.dataset.mod;
      const field = e.target.dataset.field;
      const mod = state.modules.find(m => m.id === modId);
      if (mod) {
        mod[field] = e.target.textContent.trim();
        calculateAll();
      }
    });
  });

  // Number inputs
  tbody.querySelectorAll('input[type="number"]').forEach(el => {
    el.addEventListener('input', e => {
      const modId = e.target.dataset.mod;
      const type  = e.target.dataset.type;
      const persona = e.target.dataset.persona;
      const val = parseFloat(e.target.value) || 0;
      const mod = state.modules.find(m => m.id === modId);
      if (!mod) return;

      if (type === 'self_hours')   mod.self_hours[persona]   = val;
      else if (type === 'guided_hours') mod.guided_hours[persona] = val;
      else if (type === 'guided_fee')   mod.guided_fee = val;

      calculateAll();
      if (activeTab === 'calcs') renderCalculations();
      if (activeTab === 'summary') renderSummary();
    });
  });

  // Module enable/disable toggles
  tbody.querySelectorAll('.module-toggle').forEach(el => {
    el.addEventListener('change', e => {
      const mod = state.modules.find(m => m.id === e.target.dataset.mod);
      if (!mod) return;
      mod.enabled = e.target.checked;
      e.target.closest('tr').classList.toggle('module-disabled', !e.target.checked);
      calculateAll();
      if (activeTab === 'calcs') renderCalculations();
      if (activeTab === 'summary') renderSummary();
    });
  });
}

function renderCalculations() {
  const tbody = document.getElementById('calcs-tbody');
  tbody.innerHTML = '';

  let lastModuleId = null;
  const personas = config.personas;

  // Totals accumulators
  let totSelfHrs = 0, totGuidedHrs = 0;
  let totDirSelf = 0, totDirGui = 0;
  let totOppSelf = 0, totOppGui = 0;
  let totTotSelf = 0, totTotGui = 0;
  let totDelta   = 0;

  for (const row of state.rows) {
    const tr = document.createElement('tr');
    if (row.moduleId !== lastModuleId && lastModuleId !== null) {
      tr.classList.add('module-group-separator');
    }
    lastModuleId = row.moduleId;

    const deltaCls = row.delta >= 0 ? 'delta-positive' : 'delta-negative';

    tr.innerHTML = `
      <td><strong>${row.moduleId}</strong> ${row.moduleName}</td>
      <td>${row.persona}</td>
      <td>${row.selfHours}</td>
      <td>${row.guidedHours}</td>
      <td>${formatCurrency(row.hourlyCost)}</td>
      <td>${formatCurrency(row.billingRate)}</td>
      <td>${formatCurrency(row.directCostSelf)}</td>
      <td>${formatCurrency(row.directCostGuided)}</td>
      <td>${formatCurrency(row.lostOppSelf)}</td>
      <td>${formatCurrency(row.lostOppGuided)}</td>
      <td>${formatCurrency(row.totalCostSelf)}</td>
      <td>${formatCurrency(row.totalCostGuided)}</td>
      <td><span class="${deltaCls}">${formatCurrency(row.delta)}</span></td>`;
    tbody.appendChild(tr);

    totSelfHrs += row.selfHours;
    totGuidedHrs += row.guidedHours;
    totDirSelf += row.directCostSelf;
    totDirGui  += row.directCostGuided;
    totOppSelf += row.lostOppSelf;
    totOppGui  += row.lostOppGuided;
    totTotSelf += row.totalCostSelf;
    totTotGui  += row.totalCostGuided;
    totDelta   += row.delta;
  }

  // Totals row
  const totalDeltaCls = totDelta >= 0 ? 'delta-positive' : 'delta-negative';
  const totRow = document.createElement('tr');
  totRow.classList.add('totals-row');
  totRow.innerHTML = `
    <td colspan="2">TOTALS</td>
    <td>${totSelfHrs.toFixed(1)}</td>
    <td>${totGuidedHrs.toFixed(1)}</td>
    <td colspan="2"></td>
    <td>${formatCurrency(totDirSelf)}</td>
    <td>${formatCurrency(totDirGui)}</td>
    <td>${formatCurrency(totOppSelf)}</td>
    <td>${formatCurrency(totOppGui)}</td>
    <td>${formatCurrency(totTotSelf)}</td>
    <td>${formatCurrency(totTotGui)}</td>
    <td><span class="${totalDeltaCls}">${formatCurrency(totDelta)}</span></td>`;
  tbody.appendChild(totRow);
}

function renderSummary() {
  const s = state.summary;

  // KPI Cards
  const kpiGrid = document.getElementById('kpi-grid');
  kpiGrid.innerHTML = `
    <div class="kpi-card red">
      <div class="kpi-icon">💸</div>
      <div class="kpi-label">Total Cost — Self-Implementation</div>
      <div class="kpi-value">${formatCurrency(s.totalCostSelf)}</div>
    </div>
    <div class="kpi-card green">
      <div class="kpi-icon">✅</div>
      <div class="kpi-label">Total Cost — Guided Implementation</div>
      <div class="kpi-value">${formatCurrency(s.totalCostGuided)}</div>
    </div>
    <div class="kpi-card hero">
      <div class="kpi-icon">💰</div>
      <div class="kpi-label">Cost Savings (Self − Guided)</div>
      <div class="kpi-value">${formatCurrency(s.costDifference)}</div>
    </div>
    <div class="kpi-card teal">
      <div class="kpi-icon">📈</div>
      <div class="kpi-label">ROI %</div>
      <div class="kpi-value">${s.roiPercent != null ? formatPercent(s.roiPercent) : '—'}</div>
    </div>
    <div class="kpi-card grey">
      <div class="kpi-icon">🕐</div>
      <div class="kpi-label">Payback Hours</div>
      <div class="kpi-value">${s.paybackHours != null ? s.paybackHours.toFixed(1) + ' hrs' : '—'}</div>
    </div>
    <div class="kpi-card grey">
      <div class="kpi-icon">📅</div>
      <div class="kpi-label">Project Duration</div>
      <div class="kpi-value">${s.projectDuration} wks</div>
    </div>`;

  // Top 5 table
  const byModule = getSummaryByModule().sort((a, b) => b.totalDelta - a.totalDelta);
  const top5 = byModule.slice(0, 5);
  const top5tbody = document.getElementById('top5-tbody');
  top5tbody.innerHTML = '';
  top5.forEach((m, i) => {
    const cls = m.totalDelta >= 0 ? 'delta-positive' : 'delta-negative';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>#${i + 1}</strong></td>
      <td>${m.moduleId} — ${m.moduleName}</td>
      <td><span class="${cls}">${formatCurrency(m.totalDelta)}</span></td>`;
    top5tbody.appendChild(tr);
  });

  updateCharts();
}

function renderProcessNotes() {
  const tbody = document.getElementById('process-tbody');
  tbody.innerHTML = '';

  for (let i = 0; i < state.processNotes.length; i++) {
    const n = state.processNotes[i];
    tbody.appendChild(buildProcessRow(n, i));
  }
}

function buildProcessRow(n, idx) {
  const tr = document.createElement('tr');
  const statusClass = {
    'Not Started': 'status-not-started',
    'In Progress': 'status-in-progress',
    'Complete': 'status-complete'
  }[n.status] || 'status-not-started';

  tr.innerHTML = `
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="module_id">${n.module_id ?? ''}</td>
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="handover_steps" style="min-width:200px;">${n.handover_steps ?? ''}</td>
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="owner">${n.owner ?? ''}</td>
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="documentation_needed" style="min-width:160px;">${n.documentation_needed ?? ''}</td>
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="risks" style="min-width:140px;">${n.risks ?? ''}</td>
    <td contenteditable="true" data-pn-idx="${idx}" data-pn-field="mitigation" style="min-width:140px;">${n.mitigation ?? ''}</td>
    <td>
      <select data-pn-idx="${idx}" data-pn-field="status">
        <option ${n.status === 'Not Started' ? 'selected' : ''}>Not Started</option>
        <option ${n.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
        <option ${n.status === 'Complete'    ? 'selected' : ''}>Complete</option>
      </select>
    </td>`;

  tr.querySelectorAll('[contenteditable]').forEach(el => {
    el.addEventListener('blur', e => {
      state.processNotes[e.target.dataset.pnIdx][e.target.dataset.pnField] = e.target.textContent.trim();
    });
  });

  tr.querySelector('select').addEventListener('change', e => {
    state.processNotes[e.target.dataset.pnIdx].status = e.target.value;
  });

  return tr;
}

function renderAssumptions() {
  const tbody = document.getElementById('assumptions-tbody');
  tbody.innerHTML = '';

  for (let i = 0; i < state.assumptions.length; i++) {
    tbody.appendChild(buildAssumptionRow(state.assumptions[i], i));
  }
}

function buildAssumptionRow(a, idx) {
  const tr = document.createElement('tr');

  const impactOpts   = ['High', 'Medium', 'Low'];
  const confidOpts   = ['High', 'Medium', 'Low'];

  const selectOpts = (opts, val) =>
    opts.map(o => `<option ${o === val ? 'selected' : ''}>${o}</option>`).join('');

  tr.innerHTML = `
    <td contenteditable="true" data-ass-idx="${idx}" data-ass-field="id">${a.id ?? ''}</td>
    <td contenteditable="true" data-ass-idx="${idx}" data-ass-field="text" style="min-width:280px;">${a.text ?? ''}</td>
    <td>
      <select data-ass-idx="${idx}" data-ass-field="impact">
        ${selectOpts(impactOpts, a.impact)}
      </select>
    </td>
    <td>
      <select data-ass-idx="${idx}" data-ass-field="confidence">
        ${selectOpts(confidOpts, a.confidence)}
      </select>
    </td>`;

  tr.querySelectorAll('[contenteditable]').forEach(el => {
    el.addEventListener('blur', e => {
      state.assumptions[e.target.dataset.assIdx][e.target.dataset.assField] = e.target.textContent.trim();
    });
  });

  tr.querySelectorAll('select').forEach(el => {
    el.addEventListener('change', e => {
      state.assumptions[e.target.dataset.assIdx][e.target.dataset.assField] = e.target.value;
    });
  });

  return tr;
}

function renderFormulaReference() {
  const formulas = [
    {
      name: 'Direct Cost (Self)',
      expression: 'self_hours × hourly_cost × (1 + contingency_percent)',
      description: 'The internal labour cost of running the implementation yourself, adjusted for contingency risk. Contingency covers scope creep, rework, and unforeseen complexity.'
    },
    {
      name: 'Direct Cost (Guided)',
      expression: 'guided_hours × hourly_cost × (1 + contingency_percent)\n  + (guided_fee / 4)',
      description: 'The internal labour cost under guided implementation, plus a quarter of the guided service fee (split equally across the four personas). Lower hours reflect expert knowledge transfer reducing your team\'s time investment.'
    },
    {
      name: 'Lost Opportunity Cost (Self)',
      expression: 'self_hours × billing_rate × assumed_utilization',
      description: 'Revenue foregone because your team is working on implementation instead of billable client work. Utilisation reflects the realistic proportion of those hours that would have generated revenue.'
    },
    {
      name: 'Lost Opportunity Cost (Guided)',
      expression: 'guided_hours × billing_rate × assumed_utilization',
      description: 'Same logic as self-implementation lost opportunity, but using the reduced guided hours. Guided implementation frees your team to remain billable for more of the project window.'
    },
    {
      name: 'Total Cost (Self)',
      expression: 'direct_cost_self + lost_opp_self',
      description: 'The complete cost of self-implementation for a given persona and module: direct labour expense plus foregone revenue.'
    },
    {
      name: 'Total Cost (Guided)',
      expression: 'direct_cost_guided + lost_opp_guided',
      description: 'The complete cost of guided implementation: reduced direct labour plus service fee contribution, plus reduced opportunity cost.'
    },
    {
      name: 'Delta (Savings)',
      expression: 'total_cost_self − total_cost_guided',
      description: 'The difference in total cost between approaches. A positive delta means guided implementation is cheaper (savings). A negative delta (unusual) would mean self-implementation is cheaper for that module/persona combination.'
    },
    {
      name: 'ROI %',
      expression: '(SUM(total_cost_self) − SUM(total_cost_guided)) / SUM(total_cost_guided)',
      description: 'Return on investment expressed as a percentage of the guided implementation cost. An ROI of 50% means guided saves half of what it costs relative to the guided total.'
    },
    {
      name: 'Payback Hours',
      expression: 'ABS(cost_difference) / average_billing_rate',
      description: 'How many billable hours your team needs to work to recoup the cost savings from choosing guided implementation. Divide by your average team utilisation for a calendar estimate.'
    }
  ];

  const container = document.getElementById('formula-cards');
  container.innerHTML = '';

  for (const f of formulas) {
    const card = document.createElement('div');
    card.className = 'formula-card';
    card.innerHTML = `
      <div class="formula-name">${f.name}</div>
      <div class="formula-expression">${f.expression}</div>
      <div class="formula-description">${f.description}</div>`;
    container.appendChild(card);
  }
}

// ── 5. CHART MANAGER ─────────────────────────────────────────

function initCharts() {
  const ctx1 = document.getElementById('chart1').getContext('2d');
  const ctx2 = document.getElementById('chart2').getContext('2d');

  chart1 = new Chart(ctx1, {
    type: 'bar',
    data: {
      labels: ['Self-Implementation', 'Guided Implementation'],
      datasets: [
        {
          label: 'Direct Costs',
          data: [0, 0],
          backgroundColor: '#0a1628',
          stack: 'a'
        },
        {
          label: 'Lost Opportunity',
          data: [0, 0],
          backgroundColor: '#00c2c7',
          stack: 'a'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${formatCurrency(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { stacked: true },
        y: {
          stacked: true,
          ticks: {
            callback: v => formatCurrency(v)
          }
        }
      }
    }
  });

  chart2 = new Chart(ctx2, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        label: 'Cost Savings (Self − Guided)',
        data: [],
        backgroundColor: []
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` Savings: ${formatCurrency(ctx.raw)}`
          }
        }
      },
      scales: {
        x: {
          ticks: { callback: v => formatCurrency(v) }
        }
      }
    }
  });

  chartsInitialized = true;
}

function updateCharts() {
  if (!chartsInitialized) initCharts();

  const s = state.summary;

  // Chart 1
  chart1.data.datasets[0].data = [s.totalDirectSelf, s.totalDirectGuided];
  chart1.data.datasets[1].data = [s.totalLostOppSelf, s.totalLostOppGuided];
  chart1.update();

  // Chart 2
  const byModule = getSummaryByModule();
  chart2.data.labels = byModule.map(m => m.moduleName);
  chart2.data.datasets[0].data = byModule.map(m => m.totalDelta);
  chart2.data.datasets[0].backgroundColor = byModule.map(m => m.totalDelta >= 0 ? '#00c48c' : '#e8334a');
  chart2.update();
}

// ── 6. TAB MANAGEMENT ────────────────────────────────────────

function showTab(tabName) {
  activeTab = tabName;

  document.querySelectorAll('.tab-pane').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('active'));

  document.getElementById(`tab-${tabName}`).classList.add('active');
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

  switch (tabName) {
    case 'inputs':       renderInputs();       break;
    case 'modules':      renderModules();      break;
    case 'calcs':        renderCalculations(); break;
    case 'summary':      renderSummary();      break;
    case 'process':      renderProcessNotes(); break;
    case 'assumptions':  renderAssumptions();  break;
    case 'formulas':     /* static, already rendered */ break;
  }
}

// ── 7. EVENT HANDLERS ────────────────────────────────────────

function handleInputChange(e) {
  const key = e.target.dataset.input;
  const val = parseFloat(e.target.value);

  if (key.includes('.')) {
    const [top, sub] = key.split('.');
    state.inputs[top][sub] = isNaN(val) ? 0 : val;
  } else {
    state.inputs[key] = isNaN(val) ? 0 : val;
  }

  calculateAll();

  // Only re-render the active tab (inputs tab doesn't need full rerender)
  if (activeTab === 'calcs')   renderCalculations();
  if (activeTab === 'summary') renderSummary();
}

// ── 8. INIT ──────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  // Load config
  const res = await fetch('config.json');
  config = await res.json();

  // Build state from config
  state.inputs = {
    hourly_cost:           deepClone(config.defaults.hourly_cost),
    billing_rate:          deepClone(config.defaults.billing_rate),
    assumed_utilization:   config.defaults.assumed_utilization,
    contingency_percent:   config.defaults.contingency_percent,
    average_billing_rate:  config.defaults.average_billing_rate,
    project_duration_weeks: config.defaults.project_duration_weeks
  };

  state.modules      = deepClone(config.modules).map(m => ({ ...m, enabled: true }));
  state.processNotes = deepClone(config.process_notes);
  state.assumptions  = deepClone(config.assumptions);

  // Initial calculations
  calculateAll();

  // Render initial tab
  renderInputs();

  // Render static formula reference once
  renderFormulaReference();

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });

  // Reset button
  document.getElementById('btn-reset').addEventListener('click', () => {
    state.inputs = {
      hourly_cost:           deepClone(config.defaults.hourly_cost),
      billing_rate:          deepClone(config.defaults.billing_rate),
      assumed_utilization:   config.defaults.assumed_utilization,
      contingency_percent:   config.defaults.contingency_percent,
      average_billing_rate:  config.defaults.average_billing_rate,
      project_duration_weeks: config.defaults.project_duration_weeks
    };
    calculateAll();
    renderInputs();
  });

  // Print Summary
  document.getElementById('btn-print').addEventListener('click', () => {
    window.print();
  });

  // Export CSV
  document.getElementById('btn-export').addEventListener('click', () => {
    downloadCSV(state.rows);
  });

  // Add row — Process Notes
  document.getElementById('btn-add-process').addEventListener('click', () => {
    state.processNotes.push({
      module_id: '',
      handover_steps: '',
      owner: '',
      documentation_needed: '',
      risks: '',
      mitigation: '',
      status: 'Not Started'
    });
    const tbody = document.getElementById('process-tbody');
    const idx = state.processNotes.length - 1;
    tbody.appendChild(buildProcessRow(state.processNotes[idx], idx));
  });

  // Add row — Assumptions
  document.getElementById('btn-add-assumption').addEventListener('click', () => {
    const newIdx = state.assumptions.length;
    state.assumptions.push({
      id: `A${String(newIdx + 1).padStart(2, '0')}`,
      text: '',
      impact: 'Medium',
      confidence: 'Medium'
    });
    const tbody = document.getElementById('assumptions-tbody');
    tbody.appendChild(buildAssumptionRow(state.assumptions[newIdx], newIdx));
  });
});
