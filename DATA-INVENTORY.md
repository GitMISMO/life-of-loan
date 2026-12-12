# Data Inventory: Life of Loan

| Data | Where | Personal data | Kept |
| --- | --- | --- | --- |
| The Life of Loan model (stages, diagrams, steps, write-ups, workgroups, products, map) | GitMISMO/life-of-loan-data `data/model.json` (stages, map, diagrams) and `data/docs.json` (write-ups) | None | Always; it is the product |
| Change history (what changed, what was there before, the saver's name) | `data/history-<year>-<month>.json` | Name of the person who saved | Always, as the record of changes |
| Page errors (message, where, count; emails stripped) | `data/errors.json` | None | Last 7 days, 40 kinds at most |
| Unsaved changes | That person's own browser, `tools:life-of-loan:unsaved:<email>` | Their email in the key | Until their next successful save |
| Daily storage report | `data/health-report.json` | None | Replaced daily |

No email is sent. Nothing is shared with any other system or with Trisotech.
