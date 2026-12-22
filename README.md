# ARYE.LotToRevit

Takes a New York housing project from its lot to a Revit model, stage by stage. This is the central repository of the AR|YE tools: it holds the order of the process and says which tool serves each stage.

## The stages

Project and lot, zoning analysis, HPD and MIH rules, feasibility study, concept, unit mix, blocking, massing, Revit model. The order and what each stage passes on are in `process/stages.json`.

## How the other repositories fit

| Repository | What it is for | Stage | Connection today |
|---|---|---|---|
| [ARYE.OfficeTools](https://github.com/sercamilo-hash/ARYE.OfficeTools) | Approved Revit buttons for the office | Lot, zoning, Revit model | The lot reader uses the same city sources as NYC Lot Boundary. The buttons themselves are not called yet. |
| [BauTools](https://github.com/sercamilo-hash/BauTools) | Revit tools in development | Zoning, Revit model | Not connected |
| [zr-plus](https://github.com/sercamilo-hash/zr-plus) | Zoning lookup on the web | Zoning | Not connected. Its results must be checked first: some values are fixed or assumed. |
| [BAUPLAN-DATA](https://github.com/sercamilo-hash/BAUPLAN-DATA) | Reserved for data; only a README today | None yet | Not connected |

Each repository keeps its own code. Nothing is copied here without saying where it came from, so a correction is made in one place only.

## Where things are

- `process/`: the stages and what each one reads and delivers.
- `tools/`: the code by stage, each with its instructions. Start at [tools/README.md](tools/README.md).
- `improvement/`: lessons learned and the automatic checks.
- `vercel.json`: builds the page for the web.
- `.claude/`: the roles and skills Claude uses.
