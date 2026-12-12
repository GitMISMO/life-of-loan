# Changelog

## Dec 12, 2026
- Life of Loan opens at resources.mismo.org/life-of-loan/ behind the shared sign-in, saving to GitMISMO/life-of-loan-data through the save relay.
- Start Here, The Journey (transit map, Follow a Loan, shared steps), Process Explorer (every diagram, Walk Through, Copy as BPMN), Workgroups, MISMO Products, Changes (history, Put Back, Export, Import), System Health and Help.
- Editing for people with Edit access: steps, arrows, write-ups, workgroups, products, stages and the map, with Undo.
- Write-ups are kept in their own file (data/docs.json), so each file stays well under the save limit.
- The stages, Start Here wording and transit map live only in the private data, not in this public code; the checks use a made-up model.
- A page safety list (Content-Security-Policy) names the only places the page may load code from or send data to.
