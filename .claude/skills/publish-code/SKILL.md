---
name: publish-code
description: Use whenever code was generated or changed for the lot-to-Revit workflow (scripts, pyRevit buttons, generators, checks), before calling the task done. Puts it on GitHub with run instructions tied to its stage.
---

# Publish code

Code that exists only in a chat or a temporary folder is lost. Code nobody knows when to run is not used.

## 1. Put it in its stage
`tools/<stage>/<tool-name>/`, where `<stage>` is an `id` from `process/stages.json`. A tool that serves every stage goes in `tools/all/`. One tool per folder, with its test beside it. Extend an existing tool before adding a similar one.

## 2. Write its README.md
Someone in the office who has never seen it must be able to run it. Use exactly these headings:

```markdown
# Tool name
One sentence: what it does.

## When to run it
Stage, and what must be approved before.

## What it needs
Input values and files, with units. Programs and versions.

## Run it
The exact command or button, from a clean start.

## What you get
Output, where it is saved, and how to tell it worked.

## If it fails
The likely errors and what to do.

## Tested
What was run, when, and what was NOT tested (for example: "not run inside Revit").
```

Run the command in **Run it** yourself, exactly as written, before publishing. If you cannot (Revit is not here), say so under **Tested**.

## 3. Check and publish
1. `python3 improvement/check.py --write-index` updates the table in `tools/README.md` and checks everything. If it fails, fix it; do not commit.
2. Commit only the files of this tool, with a message that says what it lets someone do.
3. Push to this repository's working branch and confirm the commit is on GitHub. If the push fails, say so: the code is not published yet.
4. Tell the user, in Spanish: what was published, its link, and the stage where it runs.

## Limits
- This repository is public: no project data, addresses, BBLs, names, keys or passwords. Project values are read from a file that stays outside the repository.
- Do not push to other repositories, merge or open a pull request without permission.
- Publishing is not approval. The office uses a tool once a person approves it.
