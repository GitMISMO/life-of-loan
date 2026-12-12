# Changelog

## Dec 12, 2026 (new look)
- Start Here is a full-screen night map with a loan travelling it, then Follow a Loan: the map follows along as you scroll through every stage, its stops and who writes its standards.
- Every Stage, Every Workgroup: ribbons join each stage to the workgroups that write its standards.
- The Journey map glows at night, with traffic flowing along every line.
- Every Diagram at a Glance on The Journey is now a directory of cards: every process with every diagram inside it named, its steps shown, and a stage filter.
- Steps show their definition from the published model; MISMO product descriptions show in full; older http links open over https.
- A step with only a definition opens in a narrower panel.
- Constellation in the Process Explorer: all 55 diagrams around the whole; hover to trace, double-click to fly in.

## Dec 12, 2026
- Life of Loan opens at resources.mismo.org/life-of-loan/ behind the shared sign-in, saving to GitMISMO/life-of-loan-data through the save relay.
- Start Here, The Journey (transit map, Follow a Loan, shared steps), Process Explorer (every diagram, Walk Through, Copy as BPMN), Workgroups, MISMO Products, Changes (history, Put Back, Export, Import), System Health and Help.
- Editing for people with Edit access: steps, arrows, write-ups, workgroups, products, stages and the map, with Undo.
- Write-ups are kept in their own file (data/docs.json), so each file stays well under the save limit.
- The stages, Start Here wording and transit map live only in the private data, not in this public code; the checks use a made-up model.
- A page safety list (Content-Security-Policy) names the only places the page may load code from or send data to.
