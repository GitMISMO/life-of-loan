# Life of Loan

**resources.mismo.org/life-of-loan/** · owner: Jonna Critchley · started Dec 12, 2026

MISMO's own Life of Loan: every stage of a mortgage, from before a borrower applies to the day the loan is paid off,
liquidated or transferred, as an interactive guide anyone can follow the first time they see it. Each stage opens into
process diagrams; every step shows the MISMO workgroups that write its standards and the MISMO products that support it.

- **Start Here**: the five stages, how to read a diagram, and a guided tour.
- **The Journey**: the whole Life of Loan as a transit map, with Follow a Loan and the shared steps between stages.
- **Process Explorer**: every diagram, drawn from the original layout; double-click a sub-process to go inside, Walk Through narrates it step by step.
- **Workgroups** and **MISMO Products**: every step each one touches.
- **Changes**: every save, with Put Back What Was There; Export and Import of the whole model.
- **System Health** and **Help**.

The model was imported once, in full, from the Trisotech model (version 2026.01) on Dec 12, 2026: 55 diagrams, 466
elements, 407 arrows and 84 write-ups. This tool is now where it lives and is kept up to date; it does not read from
or depend on Trisotech. **Copy as BPMN** on any diagram gives a standard BPMN 2.0 file other tools can open.

## Access and data

- Sign-in: the shared resources.mismo.org sign-in. People & Access key **life-of-loan** (View or Edit).
- Data: the private repository **GitMISMO/life-of-loan-data** (`data/model.json`, `data/docs.json`, `data/history-<year>-<month>.json`,
  `data/errors.json`), read and saved only through the save relay. No record, token or key is ever kept here.
- Connections: none in, none out. Team HQ reads this page's figures for its tile.

## Changing it

See [DEVELOPING.md](DEVELOPING.md). Every upload to main runs the checks in `tests/run.js`; the site publishes only if they pass.
