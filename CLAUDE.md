# PSA Implementation ROI Calculator — Claude Code Build Instructions

## Project Goal

Build a fully self-contained, single-page web application that calculates the real cost of **self-implementing PSA software** versus paying for **guided implementation**. Designed for MSP decision-makers across four internal personas (Finance, Owner, Engineer, Sales). All data, defaults, and modules are driven by `config.json` — adding a new module never requires touching source code.

---

## File Structure

```
/
├── index.html        # Single-page shell, tab navigation
├── app.js            # All logic: data loading, calculations, rendering, charts
├── styles.css        # Pax8-inspired design system
├── config.json       # All defaults, modules, process notes, assumptions
└── README.md         # How to run locally and extend config.json
```

No build step. No npm. Runs via any static file server or `python -m http.server`.

---

## config.json Schema

`config.json` is the single source of truth. Structure it exactly as follows:

```json
{
  "meta": {
    "title": "PSA Implementation ROI Calculator",
    "subtitle": "Understand the true cost of going it alone vs. guided implementation",
    "version": "1.0.0"
  },

  "defaults": {
    "hourly_cost": {
      "finance":  45,
      "owner":   120,
      "engineer": 60,
      "sales":    50
    },
    "billing_rate": {
      "finance":   0,
      "owner":   250,
      "engineer":150,
      "sales":   120
    },
    "assumed_utilization":   0.75,
    "contingency_percent":   0.15,
    "guided_fee_per_module": 0,
    "average_billing_rate":  150,
    "project_duration_weeks": 12
  },

  "personas": ["Finance", "Owner", "Engineer", "Sales"],

  "modules": [
    {
      "id": "M01",
      "name": "Departments & Teams",
      "notes": "Basic setup",
      "guided_fee": 500,
      "self_hours":   { "finance": 4,  "owner": 2,   "engineer": 8,  "sales": 2 },
      "guided_hours": { "finance": 1,  "owner": 0.5, "engineer": 2,  "sales": 0.5 }
    },
    {
      "id": "M02",
      "name": "Ticket Types & SLAs",
      "notes": "Includes SLA rules",
      "guided_fee": 700,
      "self_hours":   { "finance": 6,   "owner": 1,   "engineer": 10, "sales": 2 },
      "guided_hours": { "finance": 1.5, "owner": 0.5, "engineer": 3,  "sales": 0.5 }
    },
    {
      "id": "M03",
      "name": "Workflows & Automations",
      "notes": "Complex rules",
      "guided_fee": 1200,
      "self_hours":   { "finance": 10, "owner": 2, "engineer": 20, "sales": 4 },
      "guided_hours": { "finance": 3,  "owner": 1, "engineer": 6,  "sales": 1 }
    },
    {
      "id": "M04",
      "name": "Email Templates & Notifications",
      "notes": "Templates + testing",
      "guided_fee": 400,
      "self_hours":   { "finance": 4, "owner": 1,   "engineer": 6, "sales": 2 },
      "guided_hours": { "finance": 1, "owner": 0.5, "engineer": 2, "sales": 0.5 }
    },
    {
      "id": "M05",
      "name": "Integrations (API)",
      "notes": "Depends on APIs",
      "guided_fee": 2500,
      "self_hours":   { "finance": 12, "owner": 2, "engineer": 30, "sales": 2 },
      "guided_hours": { "finance": 4,  "owner": 1, "engineer": 8,  "sales": 0.5 }
    },
    {
      "id": "M06",
      "name": "Reporting & Dashboards",
      "notes": "Custom reports",
      "guided_fee": 900,
      "self_hours":   { "finance": 8, "owner": 2, "engineer": 12, "sales": 2 },
      "guided_hours": { "finance": 2, "owner": 1, "engineer": 4,  "sales": 0.5 }
    }
  ],

  "process_notes": [
    {
      "module_id": "M01",
      "handover_steps": "Export existing team structure from current PSA. Map departments to HaloPSA hierarchy.",
      "owner": "Engineer",
      "documentation_needed": "Org chart, current PSA export",
      "risks": "Missing inactive teams causing import errors",
      "mitigation": "Audit team list before migration",
      "status": "Not Started"
    }
  ],

  "assumptions": [
    {
      "id": "A01",
      "text": "Utilisation rate reflects billable hours achievable during implementation window.",
      "impact": "High",
      "confidence": "Medium"
    },
    {
      "id": "A02",
      "text": "Guided fee is split equally across the four personas for per-persona cost allocation.",
      "impact": "Medium",
      "confidence": "High"
    }
  ]
}
```

### How to Add a New Module (Zero Code Required)

Append an object to the `modules` array in `config.json` with a unique `id`, `name`, `notes`, `guided_fee`, and `self_hours`/`guided_hours` for each of the four personas. The app will automatically include it in all calculations, tables, charts, and the process notes tab.

---

## Calculation Formulas

Implement these exactly in JavaScript, matching the original spreadsheet logic:

```js
// Per persona, per module row:
direct_cost_self    = self_hours    * hourly_cost * (1 + contingency_percent)
direct_cost_guided  = guided_hours  * hourly_cost * (1 + contingency_percent)
                    + (guided_fee > 0 ? guided_fee / 4 : 0)

lost_opp_self       = self_hours    * billing_rate * assumed_utilization
lost_opp_guided     = guided_hours  * billing_rate * assumed_utilization

total_cost_self     = direct_cost_self   + lost_opp_self
total_cost_guided   = direct_cost_guided + lost_opp_guided

delta               = total_cost_self - total_cost_guided
// Positive delta = guided implementation is cheaper (savings)
// Negative delta = self-implementation is cheaper (unusual)
```

**Summary ROI aggregates** (sum across all rows):

```js
cost_difference = SUM(total_cost_self) - SUM(total_cost_guided)
roi_percent     = total_cost_guided === 0 ? null : cost_difference / SUM(total_cost_guided)
payback_hours   = average_billing_rate === 0 ? null : Math.abs(cost_difference) / average_billing_rate
```

---

## UI Structure — Tab-Based SPA

Use a fixed tab navigation bar below the top navbar. Tab switching is pure JS show/hide — no page reloads.

### Tabs (in order)

| # | Tab Label         | Purpose |
|---|-------------------|---------|
| 1 | **Inputs**        | Persona hourly costs, billing rates, global settings, user guide |
| 2 | **Modules**       | Editable module table — override hours and fees inline |
| 3 | **Calculations**  | Full expanded rows (module × persona), colour-coded Delta, Export CSV |
| 4 | **Summary ROI**   | KPI cards, two charts, Top 5 modules by delta |
| 5 | **Process Notes** | Per-module handover documentation table |
| 6 | **Assumptions**   | Assumption register |
| 7 | **Formula Reference** | Static display of all formulas with plain-English descriptions |

---

## Visual Design — Pax8-Inspired

Reference: https://pax8.com — dark navy navbar, electric blue CTAs, clean white cards on a light grey page background, Inter typeface.

### CSS Custom Properties

```css
:root {
  --navy:        #0a1628;
  --navy-mid:    #112240;
  --navy-card:   #1a3a5c;
  --blue:        #0066ff;
  --blue-hover:  #3385ff;
  --teal:        #00c2c7;
  --white:       #ffffff;
  --off-white:   #f4f6fa;
  --grey-100:    #e8ecf2;
  --grey-400:    #8a9bb5;
  --grey-700:    #3d4f6b;
  --red:         #e8334a;
  --red-bg:      #fdecea;
  --green:       #00c48c;
  --green-bg:    #e6faf5;
}
```

### Top Navbar

- Full-width, `--navy` background, height 64px, `display: flex; align-items: center; padding: 0 32px`
- Left: inline SVG Pax8-style logo (cloud shape or stylised "p8") in `--teal`, followed by bold white "Pax8" text
- Right: app subtitle in `--grey-400` small text
- Below navbar: a `--navy-mid` tab bar with tab buttons

### Tab Bar

- Background: `--navy-mid`
- Tab buttons: `color: --grey-400`, `padding: 0 24px`, `height: 48px`, no border
- Active tab: `color: white`, `border-bottom: 3px solid var(--blue)`
- Hover: `color: white`

### Page Content

- Background: `--off-white`
- Max-width: 1280px, centred with `margin: 0 auto`, padding: `32px 24px`

### Cards

```css
.card {
  background: var(--white);
  border-radius: 12px;
  box-shadow: 0 2px 12px rgba(10, 22, 40, 0.08);
  padding: 24px;
  margin-bottom: 24px;
}
.card-header {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--grey-400);
  margin-bottom: 16px;
}
```

### KPI Cards — Summary ROI Tab

Display 6 metric cards in a responsive 3-column grid (2-column on tablet, 1-column on mobile):

| Card | Colour tint | Value |
|------|-------------|-------|
| Total Cost — Self | `--red-bg` border-left red | SUM total_cost_self |
| Total Cost — Guided | `--green-bg` border-left green | SUM total_cost_guided |
| Cost Savings | `--blue` background, white text (hero card) | cost_difference |
| ROI % | teal tint | roi_percent |
| Payback Hours | grey tint | payback_hours |
| Project Duration | grey tint | project_duration_weeks |

Each card:
- Label: 11px uppercase `--grey-400`
- Value: 32px bold `--navy` (white on dark hero card)
- Icon: a relevant emoji or inline SVG (💰 🕐 📈 etc.)

### Tables

```css
table { width: 100%; border-collapse: collapse; font-size: 14px; }
thead tr { background: var(--navy); color: white; }
thead th { padding: 12px 16px; text-align: left; font-size: 11px;
           text-transform: uppercase; letter-spacing: 0.06em; }
tbody tr:nth-child(even) { background: var(--off-white); }
tbody td { padding: 10px 16px; color: var(--grey-700); }
.delta-positive { background: var(--green); color: white; font-weight: 700; border-radius: 4px; padding: 4px 8px; }
.delta-negative { background: var(--red);   color: white; font-weight: 700; border-radius: 4px; padding: 4px 8px; }
```

Currency: `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`
Percent: `(n * 100).toFixed(1) + '%'`

### Buttons

```css
.btn-primary {
  background: var(--blue); color: white; border: none;
  padding: 10px 20px; border-radius: 8px; font-weight: 600;
  font-size: 14px; cursor: pointer; transition: background 0.2s;
}
.btn-primary:hover { background: var(--blue-hover); }

.btn-secondary {
  background: transparent; color: var(--blue);
  border: 2px solid var(--blue); padding: 10px 20px;
  border-radius: 8px; font-weight: 600; font-size: 14px; cursor: pointer;
}
.btn-secondary:hover { background: var(--off-white); }
```

### Inputs Tab Layout

- **Card 1 — Persona Hourly Costs**: 4-column grid, one column per persona (Finance, Owner, Engineer, Sales). Each column: persona name as header label, then a number input for hourly cost.
- **Card 2 — Persona Billing Rates**: same 4-column grid, billing rate inputs.
- **Card 3 — Global Settings**: 2-column grid: Utilisation %, Contingency %, Average Billing Rate, Project Duration Weeks.
- **Card 4 — User Guide** (light blue tint `#e8f0ff` background): explains what each input does, that values update calculations live, and how to add modules via config.json.
- **"Reset to Defaults" button** (secondary style) top-right of card 1.

All inputs: `type="number"`, `min="0"`, trigger live `recalculate()` + `renderActiveTab()` on `input` event.

### Modules Tab Layout

Render config modules as an editable HTML table. Columns:

`Module ID | Name | Notes | Self Hrs (Finance) | Self Hrs (Owner) | Self Hrs (Engineer) | Self Hrs (Sales) | Guided Hrs (Finance) | Guided Hrs (Owner) | Guided Hrs (Engineer) | Guided Hrs (Sales) | Guided Fee`

- Hours and fee cells are `<input type="number">` inline, trigger recalculation on change.
- Name and Notes cells are `contenteditable`.
- Header row spans: "Self Hours" colspan 4, "Guided Hours" colspan 4 for visual grouping.

### Calculations Tab Layout

Full flat table of all 24 rows (6 modules × 4 personas) plus a summary totals row. Columns:

`Module | Persona | Self Hrs | Guided Hrs | Hourly Cost | Billing Rate | Direct Cost (Self) | Direct Cost (Guided) | Lost Opp (Self) | Lost Opp (Guided) | Total Cost (Self) | Total Cost (Guided) | Delta`

- Delta column renders `.delta-positive` or `.delta-negative` pill.
- **"Export CSV"** primary button in card header — downloads full table.
- Group rows by module visually (light separator between module groups).

### Charts (Chart.js from CDN)

Load Chart.js: `<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>`

**Chart 1 — Stacked Column: Total Cost Breakdown**
```js
{
  type: 'bar',
  data: {
    labels: ['Self-Implementation', 'Guided Implementation'],
    datasets: [
      { label: 'Direct Costs',       data: [totalDirectSelf, totalDirectGuided], backgroundColor: '#0a1628', stack: 'a' },
      { label: 'Lost Opportunity',   data: [totalLostSelf,   totalLostGuided],   backgroundColor: '#00c2c7', stack: 'a' }
    ]
  },
  options: { plugins: { title: { display: true, text: 'Total Cost Breakdown: Direct vs Opportunity Cost' } }, scales: { x: { stacked: true }, y: { stacked: true } } }
}
```

**Chart 2 — Horizontal Bar: Delta by Module**
```js
{
  type: 'bar',
  data: {
    labels: [/* module names */],
    datasets: [{
      label: 'Cost Savings (Self − Guided)',
      data: [/* delta per module, summed across personas */],
      backgroundColor: deltas.map(d => d >= 0 ? '#00c48c' : '#e8334a')
    }]
  },
  options: {
    indexAxis: 'y',
    plugins: { title: { display: true, text: 'Cost Savings by Module' } }
  }
}
```

Place charts side-by-side in a 2-column card grid. Each chart card has a `<canvas>` element.

**Top 5 Modules by Delta table** below charts: rank modules by total delta (all personas summed) descending. Columns: Rank, Module, Total Savings. Use `.delta-positive` / `.delta-negative` pill for the savings value.

### Process Notes Tab

Render `config.process_notes` as an editable table. Columns:

`Module ID | Handover Steps | Owner | Documentation Needed | Risks | Mitigation | Status`

- Status column: `<select>` with options `Not Started`, `In Progress`, `Complete`. Style with colour dots.
- `contenteditable` for text fields.
- **"+ Add Row"** button below table (secondary style) — appends a blank row.

### Assumptions Tab

Render `config.assumptions` as an editable table. Columns:

`ID | Assumption | Impact | Confidence`

- Impact and Confidence: `<select>` with `High`, `Medium`, `Low`. Render as coloured badges.
- **"+ Add Row"** button below table.

### Formula Reference Tab

Render a static card for each formula:

```
┌─────────────────────────────────────────────────────┐
│ Direct Cost (Self)                                  │
│ ─────────────────────────────────────────────────── │
│  self_hours × hourly_cost × (1 + contingency%)      │  ← monospace, --navy-mid bg
│                                                     │
│  The internal labour cost of running implementation │
│  yourself, adjusted for contingency risk.           │
└─────────────────────────────────────────────────────┘
```

Include cards for all 9 formulas (direct_cost_self, direct_cost_guided, lost_opp_self, lost_opp_guided, total_cost_self, total_cost_guided, delta, roi_percent, payback_hours).

---

## app.js Architecture

Structure `app.js` as a clean ES module with these logical sections:

```
1. CONFIG LOADER
   fetch('config.json') on DOMContentLoaded
   Merge config defaults into mutable `state` object

2. STATE OBJECT
   state = {
     inputs: { hourly_cost, billing_rate, utilization, contingency, avg_billing_rate, duration },
     modules: [...],        // mutable copy from config
     rows: [],              // calculated flat rows (module × persona)
     summary: {}            // aggregated totals
   }

3. CALCULATIONS ENGINE
   calculateRow(module, persona, inputs) → row object with all formula fields
   calculateAll() → populates state.rows and state.summary
   getSummaryByModule() → { moduleId, moduleName, totalDelta } per module

4. RENDERERS (one function per tab, called by showTab())
   renderInputs()
   renderModules()
   renderCalculations()
   renderSummary()          // also calls updateCharts()
   renderProcessNotes()
   renderAssumptions()
   renderFormulaReference() // static, only called once

5. CHART MANAGER
   let chart1, chart2;      // Chart.js instances (kept alive, not recreated)
   initCharts()             // creates instances with empty data
   updateCharts()           // calls chart.data = ... ; chart.update()

6. EVENT HANDLERS
   Tab switching → showTab(tabName)
   Input change → state.inputs update → calculateAll() → renderActiveTab()
   Module cell edit → state.modules update → calculateAll() → renderCalculations() + renderSummary()
   Reset button → state.inputs = deepClone(config.defaults) → render all
   Export CSV → downloadCSV(state.rows)

7. UTILITIES
   formatCurrency(n)   → Intl.NumberFormat USD
   formatPercent(n)    → (n*100).toFixed(1) + '%'
   downloadCSV(rows)   → builds CSV string, triggers <a download>
   deepClone(obj)      → JSON.parse(JSON.stringify(obj))
```

---

## README.md Contents

Include a `README.md` with:

- **Running locally**: `python -m http.server 8080` then open `http://localhost:8080`
- **Adding a module**: explain the `config.json` `modules` array, show a minimal example object
- **Changing defaults**: explain the `defaults` block
- **Charts**: note Chart.js is loaded from CDN, requires internet connection
- **No build step**: fully static, deployable to any CDN or file host

---

## Quality Checklist

Before finishing, verify each item:

- [ ] `config.json` loads via `fetch` — no data is hardcoded in `app.js`
- [ ] All 6 modules × 4 personas = 24 rows appear in Calculations tab
- [ ] Delta column pills are correctly green (positive) or red (negative)
- [ ] Both Chart.js charts render on Summary tab and update when inputs change
- [ ] Reset to Defaults restores all inputs to config.json values
- [ ] Export CSV produces a valid, downloadable file with all 24 rows
- [ ] Currency and percent formatting is consistent throughout
- [ ] Responsive: grids collapse to single-column at 768px viewport width
- [ ] No console errors on initial load
- [ ] Adding a new module object to `config.json` requires zero changes to `app.js` or `index.html`
- [ ] Process Notes and Assumptions "+ Add Row" buttons work
- [ ] Status and Impact/Confidence dropdowns render and save correctly
