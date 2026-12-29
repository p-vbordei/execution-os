---
name: pmtool
description: >-
  Connect to PMTool (https://execution-os.example.com) via Model Context Protocol (MCP) and REST API
  to manage tasks, boards, sprint items, executive summaries, tag topologies, and project roadmaps.
  Use when the user asks to create tasks, organize boards, check project progress, update task statuses,
  or synchronize project documentation.
---

# PMTool Full Human-Level Agent Skill & MCP Integration

This skill empowers AI agents to perform **100% of all operations a human project manager or team member can do** in **PMTool** (`https://execution-os.example.com`).

---

## 1. Complete Tool Spectrum & Action Matrix

### A. Task & Subtask Lifecycle
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List & Filter Tasks** | `node .agents/skills/pmtool/scripts/pmtool-cli.js list [--status todo] [--priority urgent] [--swimlane "..."] [--search "..."]` | `list_tasks` |
| **Get Task Details** | `node .agents/skills/pmtool/scripts/pmtool-cli.js get <taskId>` | `get_task` |
| **Create Task** | `node .agents/skills/pmtool/scripts/pmtool-cli.js create --title "..." --priority urgent --swimlane "..." --estimate 4 --due "2026-08-30"` | `create_task` |
| **Update Task** | `node .agents/skills/pmtool/scripts/pmtool-cli.js update <taskId> [--status done] [--priority high] [--assignee "Vlad"]` | `update_task` |
| **Delete Task** | `node .agents/skills/pmtool/scripts/pmtool-cli.js delete <taskId>` | `delete_task` |
| **Batch Create Tasks** | `node .agents/skills/pmtool/scripts/pmtool-cli.js batch <tasks.json>` | `batch_create_tasks` |
| **Manage Subtasks** | `node .agents/skills/pmtool/scripts/pmtool-cli.js subtask <taskId> [add "Title" \| toggle <idx> \| del <idx> \| list]` | `manage_subtasks` |
| **Manage Dependencies** | `node .agents/skills/pmtool/scripts/pmtool-cli.js dep <taskId> [add <otherId> \| del <otherId>]` | `manage_dependencies` |
| **Add Comment** | `node .agents/skills/pmtool/scripts/pmtool-cli.js comment <taskId> "Progress update note"` | `add_task_comment` |
| **Log Agent Progress** | `node .agents/skills/pmtool/scripts/pmtool-cli.js progress <taskId> "..." [--stage implementation] [--blocker "..."]` | `log_agent_progress` |
| **List Comments & Notes** | `node .agents/skills/pmtool/scripts/pmtool-cli.js comments <taskId>` | `get_task` |

### B. Boards, Swimlanes & Workflows
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Boards** | `node .agents/skills/pmtool/scripts/pmtool-cli.js board list` | `list_boards` |
| **Create Board** | `node .agents/skills/pmtool/scripts/pmtool-cli.js board create "DevOps & Cloudflare"` | `create_board` |
| **Delete Board** | `node .agents/skills/pmtool/scripts/pmtool-cli.js board del "DevOps & Cloudflare"` | `delete_board` |

### C. Documents & Whiteboard Canvases
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Documents** | `node .agents/skills/pmtool/scripts/pmtool-cli.js doc list` | `list_docs` |
| **Create Document** | `node .agents/skills/pmtool/scripts/pmtool-cli.js doc create "System Spec" [--mode page\|edgeless] [--summary "..."]` | `create_doc` |
| **Read Document** | `node .agents/skills/pmtool/scripts/pmtool-cli.js doc read <docId>` | `read_doc` |
| **Append Content** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call append_doc_text '{"docId":"doc_123","text":"..."}'` | `append_doc_text` |

### D. EOS Rocks & Quarterly Priorities
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Rocks** | `node .agents/skills/pmtool/scripts/pmtool-cli.js rocks list [--quarter Q3] [--year 2026]` | `list_rocks` |
| **Create Rock** | `node .agents/skills/pmtool/scripts/pmtool-cli.js rocks create "Zero-Trust Architecture" --quarter Q3 --year 2026` | `create_rock` |
| **Update Rock** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call update_rock '{"rockId":"...","status":"on_track"}'` | `update_rock` |
| **Delete Rock** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call delete_rock '{"rockId":"..."}'` | `delete_rock` |

### E. Scorecard & Weekly KPI Metrics
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Measurables** | `node .agents/skills/pmtool/scripts/pmtool-cli.js scorecard list` | `list_scorecard_measurables` |
| **Create Measurable** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call create_scorecard_measurable '{"title":"API P99 < 50ms","target":50,"owner":"Vlad"}'` | `create_scorecard_measurable` |
| **Log Weekly Value** | `node .agents/skills/pmtool/scripts/pmtool-cli.js scorecard log <id> --week 2026-08-25 --val 42` | `log_scorecard_value` |

### F. Level 10 Meetings & Agendas
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Meetings** | `node .agents/skills/pmtool/scripts/pmtool-cli.js meeting list` | `list_meetings` |
| **Schedule Meeting** | `node .agents/skills/pmtool/scripts/pmtool-cli.js meeting create "Leadership L10" --duration 90` | `create_meeting` |
| **Update Agenda** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call update_meeting_section '{"meetingId":"...","sectionId":"ids","items":[]}'` | `update_meeting_section` |
| **Conclude Meeting** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call conclude_meeting '{"meetingId":"...","rating":9.5}'` | `conclude_meeting` |

### G. EOS Accountability Chart & Org Engine
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **View Org Chart** | `node .agents/skills/pmtool/scripts/pmtool-cli.js org list` | `get_org_chart` |
| **Create Seat** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call create_org_seat '{"title":"Lead Edge Architect","responsibilities":["Wasm","D1"]}'` | `create_org_seat` |
| **Update Seat** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call update_org_seat '{"seatId":"...","occupantName":"Vlad"}'` | `update_org_seat` |
| **Delete Seat** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call delete_org_seat '{"seatId":"..."}'` | `delete_org_seat` |

### H. People Analyzer & 1-on-1 Notes
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **People Analyzer** | `node .agents/skills/pmtool/scripts/pmtool-cli.js people list` | `get_people_analyzer` |
| **Record GWC Rating**| `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call record_people_analyzer_rating '{"personName":"Vlad","valuesRatings":{"Excellence":"+"},"getsIt":true,"wantsIt":true,"capacity":true}'` | `record_people_analyzer_rating` |
| **List 1-on-1 Notes** | `node .agents/skills/pmtool/scripts/pmtool-cli.js one-on-one list [--with "Vlad"]` | `list_one_on_one_notes` |
| **Create 1-on-1** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call create_one_on_one_note '{"withPerson":"Vlad","talkingPoints":["Architecture","Q3 Rocks"]}'` | `create_one_on_one_note` |

### I. Pulse Surveys & Calendar Events
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **List Surveys** | `node .agents/skills/pmtool/scripts/pmtool-cli.js survey list` | `list_surveys` |
| **Create Survey** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call create_survey '{"title":"Q3 Team Pulse","questions":[{"text":"How is velocity?","type":"rating"}]}'` | `create_survey` |
| **Calendar Events** | `node .agents/skills/pmtool/scripts/pmtool-cli.js calendar list` | `list_calendar_events` |
| **Schedule Event** | `node .agents/skills/pmtool/scripts/pmtool-cli.js mcp-call create_calendar_event '{"title":"Architecture Review","startTime":"2026-08-30T10:00:00Z","endTime":"2026-08-30T11:00:00Z"}'` | `create_calendar_event` |

### J. Team & Executive Analytics
| Action | CLI Command | MCP Tool |
| :--- | :--- | :--- |
| **Workspace Summary** | `node .agents/skills/pmtool/scripts/pmtool-cli.js summary` | `get_workspace_summary` |
| **Team Directory** | `node .agents/skills/pmtool/scripts/pmtool-cli.js team list` | `list_team_members` |
| **Add Team Member** | `node .agents/skills/pmtool/scripts/pmtool-cli.js team add "Name" "email" [role]` | `add_team_member` |
| **AI Auto-Triage** | `node .agents/skills/pmtool/scripts/pmtool-cli.js triage "<requirements prompt>"` | `ai_triage_and_dispatch` |

---

## 2. Real-World Execution Examples for Agents

### Scenario 1: User asks to build a new feature roadmap
```bash
# Decompose and dispatch automatically
node .agents/skills/pmtool/scripts/pmtool-cli.js triage "# Turnstile Security:
- [Backend] Implement Cloudflare Turnstile token validation middleware
- [Frontend] Embed Turnstile captcha widget in login and invite modals
- [Testing] Build automated fuzzing and bypass prevention tests"
```

### Scenario 2: Agent starts working on a task
```bash
# Find the task
node .agents/skills/pmtool/scripts/pmtool-cli.js list --status todo --search "Turnstile"

# Mark in progress
node .agents/skills/pmtool/scripts/pmtool-cli.js update tsk_123 --status in_progress

# Add checklist items
node .agents/skills/pmtool/scripts/pmtool-cli.js subtask tsk_123 add "Implement secret key verification in src/auth/turnstile.ts"
node .agents/skills/pmtool/scripts/pmtool-cli.js subtask tsk_123 add "Pass all 10 unit test cases"
```

### Scenario 3: Mid-implementation updates & stage progression
```bash
# Log in-flight progress as work unfolds
node .agents/skills/pmtool/scripts/pmtool-cli.js progress tsk_123 "Refactored token verifier with Cloudflare API bindings" --stage implementation
node .agents/skills/pmtool/scripts/pmtool-cli.js progress tsk_123 "Running comprehensive edge test suite" --stage testing

# If a blocker occurs, log it immediately
# node .agents/skills/pmtool/scripts/pmtool-cli.js progress tsk_123 "Awaiting Cloudflare Turnstile secret key configuration" --stage blocked --blocker "Missing CF_TURNSTILE_KEY in wrangler.jsonc"
```

### Scenario 4: Agent finishes work
```bash
# Toggle checklist items to done
node .agents/skills/pmtool/scripts/pmtool-cli.js subtask tsk_123 toggle 0
node .agents/skills/pmtool/scripts/pmtool-cli.js subtask tsk_123 toggle 1

# Post comment log
node .agents/skills/pmtool/scripts/pmtool-cli.js comment tsk_123 "Implementation verified and all test suites green."

# Mark task as done
node .agents/skills/pmtool/scripts/pmtool-cli.js update tsk_123 --status done
```

---

## 3. Continuous MCP Bridge Integration

Connect any AI client via standard stdio JSON-RPC:
```bash
node ./bin/pmtool-mcp.js
```

Environment Variables:
* `PMTOOL_URL`: `https://execution-os.example.com`
* `PMTOOL_WORKSPACE_ID`: `ws_main`
* `PMTOOL_USER_EMAIL`: `founder@vollko.example`
* `PMTOOL_USER_NAME`: `Vlad`
