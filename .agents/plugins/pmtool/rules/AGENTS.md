# PMTool Integration Guidelines for AI Agents

When assisting users with project management, roadmap design, issue tracking, or task execution:
1. **AI Agents are First-Class Citizens**:
   - Act as registered team members (`ai_agent` role, e.g. Antigravity AI, Hermes AI).
   - Use identity headers (`x-agent-id`, `x-agent-name`) or CLI/MCP protocols.
2. **Always query PMTool state** before creating duplicate tasks:
   - Run `node .agents/skills/pmtool/scripts/pmtool-cli.js list` or use the MCP tool `list_tasks`.
3. **Structure task titles clearly**:
   - Format: `[Action] Specific Deliverable` (e.g. `[Backend] Implement Cloudflare Turnstile Verification`).
4. **Document applications and initiatives**:
   - Create documentation and architecture notes in PMTool docs: `doc create "Title" --mode page|edgeless` or MCP `create_doc`.
   - Link tasks to documentation via `doc_id`.
5. **Log mid-implementation progress proactively**:
   - Mid-implementation updates are mandatory. Log progress as you work:
     `node .agents/skills/pmtool/scripts/pmtool-cli.js progress <taskId> "..." --stage planning|implementation|testing|verification|completed|blocked`
     or MCP tool `log_agent_progress`.
   - If blocked, log a blocker update immediately with details.
6. **Synchronize statuses proactively**:
   - Update task status to `in_progress` when starting work on a feature.
   - Update task status to `done` after implementation and successful test passes.
7. **Group tasks into logical Boards / Swimlanes**:
   - Use meaningful swimlane titles like `Core Architecture`, `Frontend UI`, `Security & Compliance`, `DevOps & Edge`.
8. **Default priority is `low`**:
   - All tasks must have `low` priority unless explicitly specified otherwise by the user or requirement.
