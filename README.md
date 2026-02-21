# PSA Implementation ROI Calculator

A fully self-contained, single-page web application that calculates the real cost of self-implementing PSA software versus paying for guided implementation. Built for MSP decision-makers across Finance, Owner, Engineer, and Sales personas.

All data, defaults, and modules are driven by `config.json` — adding a new module never requires touching source code.

---

## Running Locally

No build step required. Serve the directory with any static file server:

```bash
python -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080) in your browser.

Alternatively, use any other static server:

```bash
# Node.js (npx)
npx serve .

# PHP
php -S localhost:8080
```

> **Note:** Charts require an internet connection — Chart.js is loaded from the jsDelivr CDN.

---

## File Structure

```
/
├── index.html        # Single-page shell, tab navigation
├── app.js            # All logic: data loading, calculations, rendering, charts
├── styles.css        # Pax8-inspired design system
├── config.json       # All defaults, modules, process notes, assumptions
└── README.md
```

---

## Adding a New Module

Open `config.json` and append an object to the `modules` array. No code changes needed — the app will automatically include it in all calculations, tables, charts, and the Process Notes tab.

**Minimum required fields:**

```json
{
  "id": "M07",
  "name": "My New Module",
  "notes": "Brief description",
  "guided_fee": 800,
  "self_hours":   { "finance": 6, "owner": 2, "engineer": 12, "sales": 2 },
  "guided_hours": { "finance": 2, "owner": 1, "engineer":  4, "sales": 1 }
}
```

| Field | Description |
|---|---|
| `id` | Unique identifier, e.g. `M07` |
| `name` | Module display name |
| `notes` | Short description shown in the Modules table |
| `guided_fee` | Total fee charged for guided delivery of this module |
| `self_hours` | Hours each persona spends on self-implementation |
| `guided_hours` | Hours each persona spends under guided implementation |

---

## Changing Defaults

Edit the `defaults` block in `config.json` to change the values loaded when the app first opens or when the user clicks **Reset to Defaults**.

```json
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
  "average_billing_rate":  150,
  "project_duration_weeks": 12
}
```

| Setting | Description |
|---|---|
| `hourly_cost` | Fully-loaded internal cost per hour per persona |
| `billing_rate` | Revenue rate per hour per persona (0 = non-billable) |
| `assumed_utilization` | Proportion of hours that are billable (0–1) |
| `contingency_percent` | Buffer applied to direct costs for scope creep (0–1) |
| `average_billing_rate` | Used for the Payback Hours calculation |
| `project_duration_weeks` | Informational; shown on the Summary ROI dashboard |

---

## Tabs

| Tab | Purpose |
|---|---|
| **Inputs** | Persona hourly costs, billing rates, global settings |
| **Modules** | Editable module table — override hours and fees inline, toggle modules on/off |
| **Calculations** | Full 24-row breakdown (6 modules × 4 personas), Export CSV |
| **Summary ROI** | KPI cards, cost breakdown chart, savings-by-module chart, Top 5 table |
| **Process Notes** | Per-module handover documentation — editable, with status tracking |
| **Assumptions** | Assumption register with Impact and Confidence ratings |
| **Formula Reference** | Plain-English descriptions of all 9 calculation formulas |

---

## Calculation Formulas

```
direct_cost_self    = self_hours × hourly_cost × (1 + contingency%)
direct_cost_guided  = guided_hours × hourly_cost × (1 + contingency%) + (guided_fee / 4)

lost_opp_self       = self_hours    × billing_rate × utilization
lost_opp_guided     = guided_hours  × billing_rate × utilization

total_cost_self     = direct_cost_self   + lost_opp_self
total_cost_guided   = direct_cost_guided + lost_opp_guided

delta               = total_cost_self - total_cost_guided   (positive = guided is cheaper)

roi_percent         = (SUM total_cost_self - SUM total_cost_guided) / SUM total_cost_guided
payback_hours       = ABS(cost_difference) / average_billing_rate
```

The guided fee is divided by 4 (one share per persona) to allocate it proportionally across the calculation rows.

---

## Deployment

The app is fully static — deploy to any CDN or file host:

- **Netlify / Vercel:** drop the folder or connect the repo, no build command needed
- **GitHub Pages:** push to a repo and enable Pages on the root
- **Azure Static Web Apps / AWS S3:** upload the four files directly
