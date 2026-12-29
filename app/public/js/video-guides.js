// PMTool — Interactive In-App Video Guides & How-To Academy Hub
// Synchronized video streaming with scene chapters, step-by-step guides, cheat sheets, and instant view jump

export const VIDEO_GUIDES_DATA = [
  {
    id: 'kanban',
    category: 'agile',
    title: 'Kanban Boards',
    fullTitle: 'Agile Kanban Boards & Execution',
    subtitle: 'Multi-column task workflows, custom swimlanes, and zero-egress R2 storage',
    viewRoute: 'kanban',
    videoUrl: '/videos/pmtool_kanban.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_kanban.jpg',
    durationFormatted: '0:29',
    duration_s: 29.48,
    badge: 'CORE WORKFLOW',
    description: 'Manage agile delivery with multi-column boards, dynamic custom swimlanes, and comprehensive task drawers featuring dynamic checklists, dependencies, and Cloudflare R2 attachments.',
    scenes: [
      {
        id: 'scene_1_boards',
        title: 'Board Architecture & Swimlanes',
        start_s: 0,
        duration_s: 9.48,
        narration: 'Welcome to PMTool. Here, distributed engineering teams manage agile delivery across multi-column Kanban boards with zero-latency synchronization.'
      },
      {
        id: 'scene_2_swimlanes_drawer',
        title: 'Task Drawer, Checklists & R2',
        start_s: 9.48,
        duration_s: 10.76,
        narration: 'Organize work across custom swimlanes and inspect rich task drawers complete with dynamic checklists, prerequisite dependencies, and zero-egress R2 cloud attachments.'
      },
      {
        id: 'scene_3_edge_performance',
        title: 'Real-Time CRDT Sync at the Edge',
        start_s: 20.24,
        duration_s: 9.24,
        narration: 'Powered by Cloudflare Workers and local-first CRDTs, every status update synchronizes instantly across your team without server cold starts.'
      }
    ],
    howTo: {
      title: 'Cum să organizezi un Sprint Agile pe Kanban și Swimlanes',
      objective: 'Gestiunea fluxurilor de lucru agile cu coloane flexibile, separare pe swimlanes și tichete detaliate cu atașamente în Cloudflare R2.',
      steps: [
        {
          num: 1,
          title: 'Navigare și Selecție Swimlane',
          text: 'Comută pe vizualizarea Kanban apăsând tasta B sau ⌘1. Folosește selectorul de Swimlanes din stânga sus pentru a alege board-ul dedicat (Frontend, Backend, Core Architecture) sau afișează toate swimlanes-urile simultan.'
        },
        {
          num: 2,
          title: 'Creare Rapidă de Sarcini',
          text: 'Apasă tasta N sau C (ori butonul "+ New Task" din antet) pentru a crea instantaneu un tichet în coloana Todo. Scrie titlul sarcinii și apasă Enter.'
        },
        {
          num: 3,
          title: 'Configurare Detaliată în Task Drawer',
          text: 'Fă clic pe cardul sarcinii pentru a deschide sertarul lateral complet. Setează estimarea de timp (în ore), adaugă subtask-uri în checklist-ul interactiv, leagă documente de arhitectură și glisează fișiere pentru stocare sigură în Cloudflare R2.'
        },
        {
          num: 4,
          title: 'Tranziție și Sincronizare în Timp Real',
          text: 'Trage cardurile între coloane (Todo → In Progress → Done). Orice modificare este distribuită în câteva milisecunde către toți membrii conectați prin Durable Objects și CRDT-uri locale.'
        }
      ],
      proTip: 'Apasă Cmd+S în interiorul sertarului de sarcini pentru a salva rapid modificările fără a folosi mouse-ul.',
      shortcuts: ['B', '⌘1', 'N', 'C', 'Cmd+S']
    }
  },
  {
    id: 'whiteboard',
    category: 'spatial',
    title: 'Edgeless Whiteboard',
    fullTitle: 'Infinite Spatial Discovery & Architecture Canvas',
    subtitle: 'AFFiNE-inspired freeform canvas, sticky notes, and smart Bézier connectors',
    viewRoute: 'board',
    videoUrl: '/videos/pmtool_whiteboard.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_whiteboard.jpg',
    durationFormatted: '0:27',
    duration_s: 26.96,
    badge: 'SPATIAL DISCOVERY',
    description: 'Transform architecture kickoff and brainstorming into structured deliverables. Connect nodes with smart Bézier arrows to resolve precedence before scheduling dates.',
    scenes: [
      {
        id: 'scene_1_canvas_overview',
        title: 'Infinite Canvas & Spatial Freedom',
        start_s: 0,
        duration_s: 8.76,
        narration: 'The Infinite Edgeless Whiteboard transforms early architecture brainstorming into concrete delivery items, inspired by AFFiNE’s spatial canvas.'
      },
      {
        id: 'scene_2_sticky_connectors',
        title: 'Sticky Notes & Bézier Connectors',
        start_s: 8.76,
        duration_s: 10.12,
        narration: 'Capture system requirements with color-coded sticky notes, structure work breakdown packages, and establish logical precedence with smart directional Bézier connectors.'
      },
      {
        id: 'scene_3_precedence_readiness',
        title: 'Constraint Resolution Before Calendar',
        start_s: 18.88,
        duration_s: 8.08,
        narration: 'By resolving technical dependencies visually during kickoff, engineering teams eliminate blockers before scheduling deadlines on the calendar.'
      }
    ],
    howTo: {
      title: 'Cum să schițezi arhitectura tehnică pe Infinite Whiteboard',
      objective: 'Explorare spațială fără margini pentru definirea modulelor tehnice și a relațiilor logice înainte de stabilirea termenelor pe calendar.',
      steps: [
        {
          num: 1,
          title: 'Deschidere Canvas Spațial Infinit',
          text: 'Comută pe Whiteboard apăsând tasta E sau ⌘5. Navighează prin panoramare (Space + Drag) și zoom liber pentru a explora întregul plan arhitectural.'
        },
        {
          num: 2,
          title: 'Plasare Notițe Colorate (Sticky Notes)',
          text: 'Fă dublu-clic oriunde pe canvas sau alege instrumentul Sticky Note pentru a adăuga idei de subsisteme, microservicii sau cerințe arhitecturale.'
        },
        {
          num: 3,
          title: 'Conectori Direcționali Bézier',
          text: 'Trage o săgeată curbată dintr-un punct de ancoră al unei note către alta pentru a defini dependența tehnică sau fluxul de date dintre componente.'
        },
        {
          num: 4,
          title: 'Conversie Directă în Sarcini de Livrare',
          text: 'Selectează orice element de pe tablă și folosește butonul dedicat din bara de acțiuni pentru a-l converti într-o sarcină reală sincronizată cu Kanban-ul.'
        }
      ],
      proTip: 'Apasă Cmd+D când ai o formă sau notiță selectată pentru a o duplica instantaneu păstrând stilul vizual.',
      shortcuts: ['E', '⌘5', 'Space+Drag', 'Cmd+D']
    }
  },
  {
    id: 'gantt',
    category: 'spatial',
    title: 'Gantt Timeline',
    fullTitle: 'Strategic Gantt Timeline & Primavera Engine',
    subtitle: 'Cascading auto-scheduling, critical path analysis, and executive milestones ◆',
    viewRoute: 'gantt',
    videoUrl: '/videos/pmtool_gantt.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_gantt.jpg',
    durationFormatted: '0:28',
    duration_s: 27.82,
    badge: 'STRATEGIC PLANNING',
    description: 'Translate work packages into interactive calendar schedules. The Primavera engine automatically recalculates critical paths, while the Milestones filter isolates leadership decision points.',
    scenes: [
      {
        id: 'scene_1_timeline_axis',
        title: 'Interactive Time Bars & Scaling',
        start_s: 0,
        duration_s: 8.14,
        narration: 'The Strategic Gantt Timeline translates work packages into interactive calendar schedules, offering seamless zoom from days to quarters.'
      },
      {
        id: 'scene_2_auto_scheduling',
        title: 'Cascading Auto-Schedule & Milestones',
        start_s: 8.14,
        duration_s: 11.77,
        narration: 'Powered by a Primavera cascading schedule engine, moving any upstream task automatically recalculates downstream paths, while the Milestones filter isolates critical executive gates.'
      },
      {
        id: 'scene_3_crdt_sync',
        title: '1:1 Synchronization with Kanban',
        start_s: 19.91,
        duration_s: 7.91,
        narration: 'Because every bar maps directly to active Kanban cards, strategic roadmaps remain synchronized with daily commits in real time.'
      }
    ],
    howTo: {
      title: 'Cum să recalculezi automat Calea Critică pe Gantt Timeline',
      objective: 'Programare automată în cascadă conform motorului Primavera și izolarea reperelor cheie pentru întâlnirile de conducere.',
      steps: [
        {
          num: 1,
          title: 'Accesare Timeline și Scalare',
          text: 'Comută pe Gantt apăsând tasta G sau ⌘2. Ajustează nivelul de zoom între Zile, Săptămâni, Luni și Trimestre pentru granularitatea dorită.'
        },
        {
          num: 2,
          title: 'Ajustare Bare și Recalculare Cascadă',
          text: 'Trage marginea oricărei bare pentru a modifica durata sau repoziționeaz-o pe axa calendaristică. Motorul Primavera mută automat sarcinile dependente (Finish-to-Start).'
        },
        {
          num: 3,
          title: 'Izolare Repere Cheie (Milestones)',
          text: 'Apasă butonul de filtrare "◆ Milestones" din bara de instrumente pentru a vedea doar porțile decizionale executive fără a fi copleșit de sarcinile mici.'
        },
        {
          num: 4,
          title: 'Monitorizare Cale Critică',
          text: 'Urmărește lanțul de sarcini marcat distinctiv pentru a identifica imediat blocajele care pot amâna data de lansare a întregului proiect.'
        }
      ],
      proTip: 'Orice modificare pe Gantt actualizează instantaneu datele din vizualizarea Listă și din sertarul fiecărei sarcini.',
      shortcuts: ['G', '⌘2', 'Zoom: Days/Weeks/Months']
    }
  },
  {
    id: 'splitview',
    category: 'agile',
    title: 'Parallel Split-View',
    fullTitle: 'Zed-Style Multi-Frame Parallel Workspace',
    subtitle: 'Simultaneous side-by-side Kanban and Gantt with draggable divider',
    viewRoute: 'split',
    videoUrl: '/videos/pmtool_splitview.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_splitview.jpg',
    durationFormatted: '0:24',
    duration_s: 24.28,
    badge: 'ZERO CONTEXT SWITCH',
    description: 'Eliminate context switching between high-level timeline planning and ground-level sprint tasks with draggable 50/50 dual panes and instant bidirectional synchronization.',
    scenes: [
      {
        id: 'scene_1_dual_panes',
        title: 'Unified Multi-Pane Workspace',
        start_s: 0,
        duration_s: 9.47,
        narration: 'PMTool’s Parallel Split-View eliminates cognitive context switching, bringing two high-density operational views into a unified multi-pane workspace.'
      },
      {
        id: 'scene_2_interactive_alignment',
        title: 'Interactive Divider & Alignment',
        start_s: 9.47,
        duration_s: 9.61,
        narration: 'Inspect agile board execution on the left while simultaneously evaluating critical path timeline dates on the right, adjusting the responsive divider with fluid ease.'
      },
      {
        id: 'scene_3_productivity_boost',
        title: 'Complete Situational Awareness',
        start_s: 19.08,
        duration_s: 5.20,
        narration: 'Engineering leaders gain total situational awareness without ever leaving their active workflow.'
      }
    ],
    howTo: {
      title: 'Cum să folosești Zed Parallel Split-View pentru productivitate maximă',
      objective: 'Lucru simultan pe două panouri paralele (ex: Kanban + Gantt sau Whiteboard + Docs) eliminând comutarea repetată de ecrane.',
      steps: [
        {
          num: 1,
          title: 'Activare Mod Split-View',
          text: 'Apasă scurtătura Cmd+\\ sau trage oricare filă de vizualizare către marginea ecranului pentru a deschide automat panourile paralele.'
        },
        {
          num: 2,
          title: 'Configurare Panouri Active',
          text: 'Setează în panoul stâng viziunea operațională imediată (de exemplu, Agile Kanban) și în panoul drept perspectiva strategică (Gantt Timeline sau Calendar).'
        },
        {
          num: 3,
          title: 'Ajustare Separator Fluid',
          text: 'Trage separatorul central pentru a da mai multă lățime ecranului pe care te concentrezi în acel moment.'
        },
        {
          num: 4,
          title: 'Sincronizare Bidirecțională Instantanee',
          text: 'Mută un card în stânga și urmărește cum bara corespondentă din dreapta se actualizează fără niciun refresh de pagină.'
        }
      ],
      proTip: 'Apasă din nou Cmd+\\ oricând pentru a reveni fluent la vizualizarea cu un singur panou complet.',
      shortcuts: ['Cmd+\\', 'Drag tab to split']
    }
  },
  {
    id: 'list_calendar',
    category: 'agile',
    title: 'Lists & Calendar',
    fullTitle: 'High-Velocity Tables & Delivery Calendar',
    subtitle: 'Spreadsheet-style inline editing, monthly calendar, and overdue alerts',
    viewRoute: 'list',
    videoUrl: '/videos/pmtool_list_calendar.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_list_calendar.jpg',
    durationFormatted: '0:25',
    duration_s: 24.57,
    badge: 'VELOCITY & AUDIT',
    description: 'Combine high-velocity spreadsheet triage with a monthly delivery calendar grid. Track upcoming milestones and detect overdue work items before they impact production.',
    scenes: [
      {
        id: 'scene_1_dense_triage',
        title: 'Spreadsheet Speed & Inline Editing',
        start_s: 0,
        duration_s: 8.07,
        narration: 'The High-Velocity List view brings spreadsheet agility to project tracking, enabling rapid keyboard-first triage and direct inline editing.'
      },
      {
        id: 'scene_2_monthly_calendar',
        title: 'Monthly Calendar & Overdue Detection',
        start_s: 8.07,
        duration_s: 9.04,
        narration: 'Transition effortlessly to the Delivery Calendar to monitor release dates, spot approaching deadlines, and pinpoint overdue tasks in a single glance.'
      },
      {
        id: 'scene_3_velocity_freedom',
        title: 'Frictionless Multi-Mode Tracking',
        start_s: 17.11,
        duration_s: 7.46,
        narration: 'Teams switch freely between tabular audits and calendar overviews, maintaining maximum velocity across all work streams.'
      }
    ],
    howTo: {
      title: 'Cum să efectuezi triaj de viteză în Liste și să monitorizezi Calendarul lunar',
      objective: 'Audit tabular dens cu editare inline rapidă și supraveghere calendaristică a termenelor limită și a sarcinilor restante.',
      steps: [
        {
          num: 1,
          title: 'Accesare Mod Tabelar (List)',
          text: 'Comută pe Liste apăsând tasta L sau ⌘3. Vei obține o vizualizare ultra-densă, potrivită pentru sortare și filtrare masivă de tichete.'
        },
        {
          num: 2,
          title: 'Editare Inline fără Deschidere de Modale',
          text: 'Fă clic direct pe câmpul de status, prioritate, responsabil sau dată din tabel pentru a modifica valorile pe loc, la fel ca într-un spreadsheet.'
        },
        {
          num: 3,
          title: 'Comutare pe Calendarul de Livrare',
          text: 'Apasă tasta M sau ⌘4 pentru a trece în modul Calendar. Vizualizează sarcinile grupate pe zile și săptămâni cu coduri de culori clare.'
        },
        {
          num: 4,
          title: 'Tratare Sarcini Restante (Overdue)',
          text: 'Sarcinile cu termen depășit sunt evidențiate distinctiv. Trage orice sarcină în căsuța unei zile viitoare pentru a o reprograma instantaneu.'
        }
      ],
      proTip: 'Apasă tasta / pentru a sări direct în bara de căutare și a filtra lista după cuvinte cheie.',
      shortcuts: ['L', '⌘3', 'M', '⌘4', '/']
    }
  },
  {
    id: 'docs',
    category: 'governance',
    title: 'Documents Hub',
    fullTitle: 'Dual-Mode Markdown Documentation & SOPs',
    subtitle: 'Split-pane editing, live preview, Cloudflare D1 auto-save, and task-linked RFCs',
    viewRoute: 'page',
    videoUrl: '/videos/pmtool_docs.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_docs.jpg',
    durationFormatted: '0:27',
    duration_s: 27.45,
    badge: 'KNOWLEDGE BASE',
    description: 'Embed institutional knowledge directly into your delivery pipeline. Draft specifications and architecture RFCs in a synchronized split-pane Markdown editor with D1 auto-saving.',
    scenes: [
      {
        id: 'scene_1_knowledge_hub',
        title: 'Integrated Engineering SOP Hub',
        start_s: 0,
        duration_s: 8.35,
        narration: 'The Integrated Documentation Hub embeds institutional engineering knowledge and standard operating procedures directly into your delivery pipeline.'
      },
      {
        id: 'scene_2_split_markdown',
        title: 'Split Markdown Editor & D1 Auto-Save',
        start_s: 8.35,
        duration_s: 9.30,
        narration: 'Draft architecture RFCs and technical specifications in a dual-pane Markdown editor with synchronized live preview and automatic saving to Cloudflare D1.'
      },
      {
        id: 'scene_3_traceable_specs',
        title: 'Task-Linked Architecture Decisions',
        start_s: 17.65,
        duration_s: 9.80,
        narration: 'Linking documentation directly to tasks guarantees that architecture decisions, runbooks, and acceptance criteria are always accessible in context.'
      }
    ],
    howTo: {
      title: 'Cum să redactezi SOP-uri și RFC-uri conectate la sarcini în Docs Hub',
      objective: 'Păstrarea deciziilor de arhitectură, a ghidurilor operaționale și a specificațiilor direct legate de tichetele de execuție.',
      steps: [
        {
          num: 1,
          title: 'Deschidere Docs Hub și Creare Document',
          text: 'Apasă tasta K sau ⌘7 (ori comută la Document cu tasta D) și creează o pagină nouă specificând titlul și spațiul de lucru.'
        },
        {
          num: 2,
          title: 'Scriere Markdown cu Previzualizare Live',
          text: 'Redactează specificația în editorul pe două coloane. Sintaxa Markdown (titluri, blocuri de cod, tabele, checklist-uri) este randată instant în panoul drept.'
        },
        {
          num: 3,
          title: 'Salvare Automată în Cloudflare D1',
          text: 'Fiecare caracter introdus este salvat automat pe edge în baza de date Cloudflare D1, garantând persistență fără pierdere de date.'
        },
        {
          num: 4,
          title: 'Legare Document de Tichete de Livrare',
          text: 'Copiază identificatorul documentului (doc_id) și atașează-l în Task Drawer-ul sarcinilor aferente pentru ca dezvoltatorii să aibă specificația la un clic distanță.'
        }
      ],
      proTip: 'Documentele pot fi comutate oricând între modul pagină Markdown și modul edgeless canvas liber.',
      shortcuts: ['K', '⌘7', 'D', '⌘6']
    }
  },
  {
    id: 'topology',
    category: 'governance',
    title: '4D Tag Topology',
    fullTitle: 'Multidimensional Tag Taxonomy & Governance',
    subtitle: 'Cross-cutting matrix across Projects, Domains, Risk Tiers, and Decision Roles',
    viewRoute: 'topology',
    videoUrl: '/videos/pmtool_topology.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_topology.jpg',
    durationFormatted: '0:25',
    duration_s: 25.35,
    badge: 'ENTERPRISE GOVERNANCE',
    description: 'Eliminate tag chaos with a structured 4D matrix. Pivot initiatives across business domains, risk tiers, and executive ownership for effortless compliance auditing.',
    scenes: [
      {
        id: 'scene_1_governance_matrix',
        title: 'Structured 4D Tag Taxonomy',
        start_s: 0,
        duration_s: 8.23,
        narration: 'The 4D Tag Topology view eliminates keyword clutter by establishing a structured taxonomy matrix across your entire enterprise.'
      },
      {
        id: 'scene_2_multidimensional_pivot',
        title: 'Multidimensional Classification & Pivot',
        start_s: 8.23,
        duration_s: 9.68,
        narration: 'Organize and pivot work items across business domains, risk tiers, project initiatives, and executive decision roles with universal tag filtering.'
      },
      {
        id: 'scene_3_audit_clarity',
        title: 'Transparent Cross-Cutting Ownership',
        start_s: 17.91,
        duration_s: 7.45,
        narration: 'This rigorous architecture gives leadership transparent ownership and effortless cross-cutting compliance across complex portfolios.'
      }
    ],
    howTo: {
      title: 'Cum să clasifici proiectele în matricea 4D de Topologie a Etichetelor',
      objective: 'Eliminarea etichetelor haotice printr-o clasificare pe 4 dimensiuni structurate: Proiecte, Domenii, Niveluri de Risc și Roluri Decizionale.',
      steps: [
        {
          num: 1,
          title: 'Deschidere Tag Topology Matrix',
          text: 'Comută pe vizualizarea Topologie din meniu sau apasă ⌘7 în bara superioară pentru a vizualiza matricea structurată.'
        },
        {
          num: 2,
          title: 'Clasificare pe Niveluri de Risc (Risk Tiers)',
          text: 'Organizează inițiativele pe niveluri: Tier 1 (Mission Critical / Securitate), Tier 2 (Operațiuni & Backend) și Tier 3 (Productivitate internă).'
        },
        {
          num: 3,
          title: 'Asignare Roluri Decizionale de Conducere',
          text: 'Conectează fiecare etichetă la un rol de decizie (ex: Lead Architect, Security Officer, Product Owner) pentru proprietate clară.'
        },
        {
          num: 4,
          title: 'Filtrare Transversală Universală',
          text: 'Fă clic pe oricare etichetă din matrice pentru a filtra instantaneu toate sarcinile din proiect conform acelei perspective de audit.'
        }
      ],
      proTip: 'Folosește gruparea pe tag_category sau tag_role din meniul Group By din antet pentru pivotare dinamică.',
      shortcuts: ['T', '⌘7', 'Group By: Tag Role']
    }
  },
  {
    id: 'mcp_ai',
    category: 'ai',
    title: 'AI Gateway (MCP)',
    fullTitle: 'Native Model Context Protocol Gateway (/mcp)',
    subtitle: 'Autonomous AI teammates, JSON-RPC tool invocation, and zero administrative friction',
    viewRoute: 'mcp',
    videoUrl: '/videos/pmtool_mcp_ai.mp4',
    thumbnailUrl: '/videos/thumbnails/pmtool_mcp_ai.jpg',
    durationFormatted: '0:28',
    duration_s: 27.63,
    badge: 'HYBRID AI TEAMMATES',
    description: 'Empower autonomous AI agents (Antigravity, Claude, Hermes) as registered team members. Agents query state, log mid-implementation progress, and call tools via native JSON-RPC.',
    scenes: [
      {
        id: 'scene_1_agent_first',
        title: 'AI Agents as First-Class Teammates',
        start_s: 0,
        duration_s: 8.00,
        narration: 'PMTool treats autonomous AI agents as first-class team members through a native Model Context Protocol gateway at slash MCP.'
      },
      {
        id: 'scene_2_jsonrpc_tooling',
        title: 'JSON-RPC Tooling & Automated Progress',
        start_s: 8.00,
        duration_s: 11.44,
        narration: 'Agents like Antigravity and Claude authenticate securely via JSON-RPC, query live board state, log mid-implementation updates, and execute tools without human overhead.'
      },
      {
        id: 'scene_3_hybrid_future',
        title: 'The Future of Collaborative Engineering',
        start_s: 19.44,
        duration_s: 8.19,
        narration: 'By unifying human developers and autonomous AI teammates at the edge, PMTool defines the new frontier of collaborative engineering.'
      }
    ],
    howTo: {
      title: 'Cum să integrezi Agenți AI Autonomi prin Model Context Protocol (/mcp)',
      objective: 'Colaborare hibridă om-AI: agenții software sunt membri înregistrați de echipă cu acces securizat la unelte JSON-RPC.',
      steps: [
        {
          num: 1,
          title: 'Verificare Punct Final MCP',
          text: 'Comută la panoul AI Gateway (tasta A) sau inspectează endpoint-ul nativ la https://execution-os.example.com/mcp. Acest server oferă peste 111 unelte specifice de management.'
        },
        {
          num: 2,
          title: 'Configurare Client Asistent AI',
          text: 'Conectează agentul tău (Antigravity, Claude Desktop, Hermes) adăugând serverul în fișierul de configurare sau apelând comanda CLI locală node bin/pmtool-mcp.js.'
        },
        {
          num: 3,
          title: 'Execuție Automatizată a Uneltelor',
          text: 'Agentul AI utilizează protocoale JSON-RPC standard pentru interogarea stării (list_tasks), crearea de tichete (create_task) și actualizarea stării de livrare.'
        },
        {
          num: 4,
          title: 'Jurnalizare Progres în Timp Real',
          text: 'Pe măsură ce lucrează, agentul AI trimite rapoarte de progres intermediare (planning, implementation, verification) vizibile direct în sertarul sarcinii.'
        }
      ],
      proTip: 'Rulează puntea MCP direct prin stdio pe mașina ta locală: node bin/pmtool-mcp.js pentru latență minimă.',
      shortcuts: ['A', 'node bin/pmtool-mcp.js']
    }
  }
];

// Active State for Dedicated View & Modal
let activeVideoGuideId = 'kanban';
let activeHowToCategory = 'all';
let activeHowToSearchQuery = '';
let activeHowToSpeed = 1;
let expandedGuideAccordionId = 'kanban';

// =============================================================================
// 1. DEDICATED HOW-TO ACADEMY VIEW RENDERER
// =============================================================================
export function renderHowToView() {
  const container = document.getElementById('panel-howto');
  if (!container) return;

  const currentItem = VIDEO_GUIDES_DATA.find(g => g.id === activeVideoGuideId) || VIDEO_GUIDES_DATA[0];

  // Filter items for Grid & Guides based on category and search
  const filteredItems = VIDEO_GUIDES_DATA.filter(item => {
    const matchCategory = activeHowToCategory === 'all' || item.category === activeHowToCategory;
    const matchSearch = !activeHowToSearchQuery ||
      item.title.toLowerCase().includes(activeHowToSearchQuery.toLowerCase()) ||
      item.fullTitle.toLowerCase().includes(activeHowToSearchQuery.toLowerCase()) ||
      item.subtitle.toLowerCase().includes(activeHowToSearchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(activeHowToSearchQuery.toLowerCase()) ||
      item.howTo?.title.toLowerCase().includes(activeHowToSearchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  container.innerHTML = `
    <!-- Hero Banner with Stats -->
    <div class="howto-hero-banner">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
        <div style="max-width:760px;">
          <h1 style="font-size:24px; font-weight:800; color:var(--text-primary); margin:0 0 8px 0; letter-spacing:-0.5px;">
            PMTool Academy & Ghiduri Practice de Utilizare
          </h1>
          <p style="font-size:13.5px; color:var(--text-muted); margin:0; line-height:1.55;">
            Învață să stăpânești suita completă PMTool: fluxuri agile Kanban cu swimlanes, arhitectură vizuală pe Whiteboard infinit, recalculare în cascadă pe Gantt Timeline și orchestrare de agenți AI prin Model Context Protocol (/mcp). Toate demonstrațiile video sunt sincronizate la milisecundă și redate în Full HD 1080p.
          </p>
        </div>

        <div style="display:flex; align-items:center; gap:8px;">
          <button class="btn-primary" onclick="window.startDemoTour?.()" style="height:36px; padding:0 14px; font-size:12.5px; display:inline-flex; align-items:center; gap:6px; ">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
            <span>Pornește Turul Interactiv (Alt+D)</span>
          </button>
          <button class="btn-secondary" onclick="window.openVideoGuidesModal('${activeVideoGuideId}')" style="height:36px; padding:0 12px; font-size:12.5px; display:inline-flex; align-items:center; gap:6px;" title="Deschide player plutitor">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
            <span>Player Modal</span>
          </button>
        </div>
      </div>

      <!-- Quick Stats Metrics -->
      <div class="howto-stats-grid">
        <div class="howto-stat-card">
          <div class="howto-stat-icon">${window.getLineIcon?.("play", 18) || ""}</div>
          <div>
            <div style="font-size:16px; font-weight:800; color:var(--text-primary);">8 Video Demos</div>
            <div style="font-size:11px; color:var(--text-muted);">Randate 1080p 60fps</div>
          </div>
        </div>
        <div class="howto-stat-card">
          <div class="howto-stat-icon">${window.getLineIcon?.("clock", 18) || ""}</div>
          <div>
            <div style="font-size:16px; font-weight:800; color:var(--text-primary);">Zero-Drift</div>
            <div style="font-size:11px; color:var(--text-muted);">Sincronizare cadru cu cadru</div>
          </div>
        </div>
        <div class="howto-stat-card">
          <div class="howto-stat-icon">${window.getLineIcon?.("doc", 18) || ""}</div>
          <div>
            <div style="font-size:16px; font-weight:800; color:var(--text-primary);">8 Ghiduri Pas cu Pas</div>
            <div style="font-size:11px; color:var(--text-muted);">Rețete practice și scurtături</div>
          </div>
        </div>
        <div class="howto-stat-card">
          <div class="howto-stat-icon">${window.getLineIcon?.("bot", 18) || ""}</div>
          <div>
            <div style="font-size:16px; font-weight:800; color:var(--text-primary);">MCP Gateway</div>
            <div style="font-size:11px; color:var(--text-muted);">111 unelte AI JSON-RPC</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Filter Pills & Search Bar -->
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:4px 0;">
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <button class="howto-category-pill ${activeHowToCategory === 'all' ? 'active' : ''}" onclick="window.setHowToCategory('all')">
          <span>Toate Modulele (8)</span>
        </button>
        <button class="howto-category-pill ${activeHowToCategory === 'agile' ? 'active' : ''}" onclick="window.setHowToCategory('agile')">
          <span>Agile & Execuție (3)</span>
        </button>
        <button class="howto-category-pill ${activeHowToCategory === 'spatial' ? 'active' : ''}" onclick="window.setHowToCategory('spatial')">
          <span>Arhitectură & Spațial (2)</span>
        </button>
        <button class="howto-category-pill ${activeHowToCategory === 'governance' ? 'active' : ''}" onclick="window.setHowToCategory('governance')">
          <span>Guvernanță & Docs (2)</span>
        </button>
        <button class="howto-category-pill ${activeHowToCategory === 'ai' ? 'active' : ''}" onclick="window.setHowToCategory('ai')">
          <span>AI & Tooling (1)</span>
        </button>
      </div>

      <div style="position:relative; display:flex; align-items:center;">
        <input type="text" class="search-input" id="howto-search-input" aria-label="Caută ghiduri video" placeholder="Caută după modul, scenă sau scurtătură..." value="${escapeHtml(activeHowToSearchQuery)}" oninput="window.onHowToSearch(this.value)" style="width:280px; height:32px; padding-left:28px; font-size:12px; border-radius:6px;">
        <svg style="position:absolute; left:9px; pointer-events:none; color:var(--text-muted);" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
      </div>
    </div>

    <!-- Featured Theater & Interactive Player Section -->
    <div class="howto-theater-container" id="howto-theater-section">
      <!-- Left: Video Frame & Controls -->
      <div class="howto-theater-player-box">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:10px; font-weight:800; padding:2px 8px; border-radius:4px; background:var(--brand-amber-tint, rgba(245,158,11,0.15)); color:var(--brand-amber); letter-spacing:0.5px;">${currentItem.badge}</span>
            <span style="font-size:12px; color:var(--text-muted); font-weight:600;">Durată: ${currentItem.durationFormatted} (${currentItem.duration_s.toFixed(1)}s)</span>
          </div>
          <span style="font-size:11px; color:var(--accent-green, #10b981); font-weight:700; display:inline-flex; align-items:center; gap:4px;">
            <span style="width:6px; height:6px; border-radius:50%; background:#10b981; display:inline-block;"></span> 1080p Muxed Audio
          </span>
        </div>

        <div style="font-size:18px; font-weight:800; color:var(--text-primary); margin-bottom:2px;">
          ${currentItem.fullTitle}
        </div>
        <div style="font-size:12.5px; color:var(--text-muted); margin-bottom:8px;">
          ${currentItem.subtitle}
        </div>

        <div class="howto-video-frame">
          <video id="howto-view-player" controls preload="metadata" playsinline poster="${currentItem.thumbnailUrl}" src="${currentItem.videoUrl}"></video>
        </div>

        <!-- Video Player Action Bar -->
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-top:4px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="font-size:11.5px; color:var(--text-muted); font-weight:600;">Viteză redare:</span>
            <button class="btn-icon-subtle ${activeHowToSpeed === 1 ? 'active' : ''}" onclick="window.setHowToSpeed(1)" style="font-size:11px; padding:2px 6px; font-weight:700; ${activeHowToSpeed === 1 ? 'color:var(--brand-amber); border:1px solid rgba(245,158,11,0.3);' : ''}">1.0x</button>
            <button class="btn-icon-subtle ${activeHowToSpeed === 1.25 ? 'active' : ''}" onclick="window.setHowToSpeed(1.25)" style="font-size:11px; padding:2px 6px; font-weight:700; ${activeHowToSpeed === 1.25 ? 'color:var(--brand-amber); border:1px solid rgba(245,158,11,0.3);' : ''}">1.25x</button>
            <button class="btn-icon-subtle ${activeHowToSpeed === 1.5 ? 'active' : ''}" onclick="window.setHowToSpeed(1.5)" style="font-size:11px; padding:2px 6px; font-weight:700; ${activeHowToSpeed === 1.5 ? 'color:var(--brand-amber); border:1px solid rgba(245,158,11,0.3);' : ''}">1.5x</button>
          </div>

          <div style="display:flex; align-items:center; gap:8px;">
            <button class="btn-secondary" onclick="window.openVideoGuidesModal('${currentItem.id}')" style="height:30px; padding:0 10px; font-size:11.5px; display:inline-flex; align-items:center; gap:5px;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="9" y1="3" x2="9" y2="21"></line></svg>
              <span>Deschide Popout</span>
            </button>
            <button class="btn-primary" onclick="window.jumpToViewFromHowTo('${currentItem.viewRoute}')" style="height:30px; padding:0 14px; font-size:12px; display:inline-flex; align-items:center; gap:6px;">
              <span>🚀 Încearcă acum în ${currentItem.title}</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Detailed Scene Chapters & Overview -->
      <div class="howto-theater-sidebar">
        <div>
          <div style="font-size:12px; font-weight:700; text-transform:uppercase; color:var(--text-muted); letter-spacing:0.5px; margin-bottom:6px;">Prezentare Generală</div>
          <div style="font-size:12.5px; color:var(--text-secondary, #cbd5e1); line-height:1.55;">
            ${currentItem.description}
          </div>
        </div>

        <div style="height:1px; background:var(--border-subtle); margin:2px 0;"></div>

        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:12px; font-weight:700; text-transform:uppercase; color:var(--text-muted); letter-spacing:0.5px;">Capitole Sincronizate (Scene Seeking)</span>
            <span style="font-size:11px; color:var(--brand-amber); font-weight:600;">Clic pentru salt la secundă</span>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${currentItem.scenes.map((s, idx) => `
              <div class="video-scene-card" onclick="window.seekHowToScene(${s.start_s})" title="Sari la ${s.start_s.toFixed(1)}s">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                  <span style="font-size:11px; font-weight:700; color:var(--brand-amber);">SCENA ${idx + 1} (${s.start_s.toFixed(1)}s)</span>
                  <span style="font-size:10.5px; color:var(--text-muted);">${s.duration_s.toFixed(1)} secunde</span>
                </div>
                <div style="font-size:12.5px; font-weight:700; color:var(--text-primary); margin-bottom:4px;">${s.title}</div>
                <div style="font-size:11.5px; color:var(--text-muted); line-height:1.45;">"${s.narration}"</div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Practical Guide Pro Tip Box -->
        ${currentItem.howTo ? `
          <div class="howto-pro-tip">
            <span style="font-size:15px;">💡</span>
            <span><strong>Pro Tip:</strong> ${currentItem.howTo.proTip}</span>
          </div>
        ` : ''}
      </div>
    </div>

    <!-- Video Library Grid Section -->
    <div style="margin-top:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div>
          <h2 style="font-size:18px; font-weight:800; color:var(--text-primary); margin:0;">Bibliotecă Video Demonstrativă (8 Module)</h2>
          <p style="font-size:12px; color:var(--text-muted); margin:4px 0 0 0;">Fă clic pe oricare demonstrație pentru a o viziona în ecranul principal sau accesează direct modulul în PMTool.</p>
        </div>
        <span style="font-size:12px; font-weight:700; color:var(--brand-amber);">${filteredItems.length} din 8 videoclipuri</span>
      </div>

      <div class="howto-video-grid">
        ${filteredItems.map(item => `
          <div class="howto-video-card ${item.id === activeVideoGuideId ? 'active' : ''}" onclick="window.selectHowToGuide('${item.id}', true)">
            <div class="howto-video-thumb-wrap">
              <img src="${item.thumbnailUrl}" alt="${item.fullTitle}" loading="lazy">
              <div class="howto-video-thumb-overlay">
                <div style="width:40px; height:40px; border-radius:50%; background:var(--brand-amber); color:#08090a; display:flex; align-items:center; justify-content:center; box-shadow:0 0 16px rgba(245,158,11,0.5);">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                </div>
              </div>
              <div style="position:absolute; bottom:6px; right:8px; padding:2px 6px; border-radius:4px; background:rgba(0,0,0,0.8); font-size:10.5px; font-weight:700; color:#fff;">
                ${item.durationFormatted}
              </div>
              <div style="position:absolute; top:6px; left:8px; padding:2px 6px; border-radius:4px; background:rgba(245,158,11,0.2); border:1px solid rgba(245,158,11,0.4); font-size:9.5px; font-weight:800; color:var(--brand-amber); backdrop-filter:blur(4px);">
                ${item.badge}
              </div>
            </div>

            <div style="padding:12px 14px; display:flex; flex-direction:column; flex:1; gap:6px;">
              <div style="font-size:13.5px; font-weight:700; color:var(--text-primary);">${item.title}</div>
              <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
                ${item.subtitle}
              </div>
              <div style="margin-top:auto; padding-top:8px; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:11px; font-weight:700; color:var(--brand-amber);">▶ Vizionează Demo</span>
                <button class="btn-icon-subtle" onclick="event.stopPropagation(); window.jumpToViewFromHowTo('${item.viewRoute}')" title="Deschide în aplicație" style="font-size:11px; color:var(--text-muted);">
                  Deschide →
                </button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- Step-by-Step Practical Guides Accordion Section -->
    <div style="margin-top:14px;">
      <div style="margin-bottom:14px;">
        <h2 style="font-size:18px; font-weight:800; color:var(--text-primary); margin:0;">Rețete & Ghiduri Practice Pas cu Pas</h2>
        <p style="font-size:12px; color:var(--text-muted); margin:4px 0 0 0;">Instrucțiuni clare de execuție operațională pentru fiecare flux de lucru esențial din PMTool.</p>
      </div>

      <div class="howto-guides-accordion">
        ${filteredItems.map(item => {
          if (!item.howTo) return '';
          const isExpanded = item.id === expandedGuideAccordionId;
          return `
            <div class="howto-guide-item ${isExpanded ? 'expanded' : ''}" id="guide-accordion-${item.id}">
              <div class="howto-guide-header" onclick="window.toggleGuideAccordion('${item.id}')">
                <div style="display:flex; align-items:center; gap:12px;">
                  <span style="font-size:11px; font-weight:800; padding:3px 8px; border-radius:4px; background:var(--brand-amber-tint, rgba(245,158,11,0.15)); color:var(--brand-amber);">${item.badge}</span>
                  <div>
                    <div style="font-size:14px; font-weight:700; color:var(--text-primary);">${item.howTo.title}</div>
                    <div style="font-size:11.5px; color:var(--text-muted);">${item.howTo.objective}</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <span style="font-size:12px; color:var(--brand-amber); font-weight:700;">${isExpanded ? '▲ Închide' : '▼ Detalii Pași'}</span>
                </div>
              </div>

              ${isExpanded ? `
                <div class="howto-guide-body">
                  <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:16px;">
                    ${item.howTo.steps.map(s => `
                      <div class="howto-step-row">
                        <div class="howto-step-num">${s.num}</div>
                        <div>
                          <div style="font-size:13px; font-weight:700; color:var(--text-primary); margin-bottom:3px;">${s.title}</div>
                          <div style="font-size:12px; color:var(--text-muted); line-height:1.5;">${s.text}</div>
                        </div>
                      </div>
                    `).join('')}
                  </div>

                  <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:20px; padding-top:14px; border-top:1px solid var(--border-subtle);">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <span style="font-size:11.5px; color:var(--text-muted); font-weight:600;">Scurtături Recomandate:</span>
                      ${item.howTo.shortcuts.map(sc => `<span class="howto-shortcut-badge">${sc}</span>`).join('')}
                    </div>

                    <div style="display:flex; align-items:center; gap:8px;">
                      <button class="btn-secondary" onclick="window.selectHowToGuide('${item.id}', true)" style="height:30px; padding:0 10px; font-size:11.5px;">
                        <span>▶ Vizionează Demo</span>
                      </button>
                      <button class="btn-primary" onclick="window.jumpToViewFromHowTo('${item.viewRoute}')" style="height:30px; padding:0 12px; font-size:11.5px;">
                        <span>Deschide Modulul →</span>
                      </button>
                    </div>
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Power User Keyboard Shortcuts Cheat Sheet -->
    <div style="margin-top:16px; background:var(--bg-surface, #15181b); border:1px solid var(--border-subtle); border-radius:var(--radius-lg, 12px); padding:20px 24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:18px;">⌨️</span>
          <h2 style="font-size:16px; font-weight:800; color:var(--text-primary); margin:0;">Tabel Rapid de Scurtături & Productivitate (Developer Cheatsheet)</h2>
        </div>
        <button class="btn-secondary" onclick="window.toggleShortcutsModal?.()" style="font-size:11.5px; padding:2px 8px;">Vezi Toate (?)</button>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(230px, 1fr)); gap:16px;">
        <div>
          <div style="font-size:11px; font-weight:800; text-transform:uppercase; color:var(--brand-amber); margin-bottom:8px; letter-spacing:0.5px;">Navigare Vederi Principale</div>
          <div style="display:flex; flex-direction:column; gap:6px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;"><span>Kanban Board</span><span class="howto-shortcut-badge">B · ⌘1</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Gantt Timeline</span><span class="howto-shortcut-badge">G · ⌘2</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Tabel Liste</span><span class="howto-shortcut-badge">L · ⌘3</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Calendar Lunar</span><span class="howto-shortcut-badge">M · ⌘4</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Edgeless Whiteboard</span><span class="howto-shortcut-badge">E · ⌘5</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Docs Hub & Page</span><span class="howto-shortcut-badge">K · ⌘6</span></div>
            <div style="display:flex; justify-content:space-between;"><span>4D Tag Topology</span><span class="howto-shortcut-badge">T · ⌘7</span></div>
            <div style="display:flex; justify-content:space-between;"><span>How-To & Videos</span><span class="howto-shortcut-badge">H · ⌘9</span></div>
          </div>
        </div>

        <div>
          <div style="font-size:11px; font-weight:800; text-transform:uppercase; color:var(--brand-amber); margin-bottom:8px; letter-spacing:0.5px;">Acțiuni Rapide & Triaj</div>
          <div style="display:flex; flex-direction:column; gap:6px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;"><span>Creare Sarcină Nouă</span><span class="howto-shortcut-badge">N · C</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Focalizare Căutare Globală</span><span class="howto-shortcut-badge">/</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Command Palette Omnibar</span><span class="howto-shortcut-badge">⌘K</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Salvare Sertar Sarcină</span><span class="howto-shortcut-badge">⌘S</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Tur Interactiv Demo</span><span class="howto-shortcut-badge">Alt+D</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Comutare Meniu Zen Mode</span><span class="howto-shortcut-badge">⌘\\</span></div>
          </div>
        </div>

        <div>
          <div style="font-size:11px; font-weight:800; text-transform:uppercase; color:var(--brand-amber); margin-bottom:8px; letter-spacing:0.5px;">Colaborare & Spațiu</div>
          <div style="display:flex; flex-direction:column; gap:6px; font-size:12px;">
            <div style="display:flex; justify-content:space-between;"><span>Comutare Parallel Split</span><span class="howto-shortcut-badge">⌘\\</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Panoramare Whiteboard</span><span class="howto-shortcut-badge">Space + Drag</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Duplicare Nod Spațial</span><span class="howto-shortcut-badge">⌘D</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Închidere Modale & Drawers</span><span class="howto-shortcut-badge">Esc</span></div>
            <div style="display:flex; justify-content:space-between;"><span>Deschidere Ghiduri Video</span><span class="howto-shortcut-badge">H</span></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// =============================================================================
// 2. INTERACTIVE CONTROLLERS & ACTIONS
// =============================================================================

export function selectHowToGuide(guideId, autoScrollToTheater = false) {
  activeHowToGuideId = guideId;
  expandedGuideAccordionId = guideId;

  const player = document.getElementById('howto-view-player');
  const item = VIDEO_GUIDES_DATA.find(g => g.id === guideId) || VIDEO_GUIDES_DATA[0];

  if (player) {
    player.src = item.videoUrl;
    player.poster = item.thumbnailUrl;
    player.load();
    player.playbackRate = activeHowToSpeed;
  }

  // Re-render whole view to refresh active borders, scene cards and open accordion
  renderHowToView();

  if (autoScrollToTheater) {
    const theater = document.getElementById('howto-theater-section');
    if (theater) {
      theater.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

export function setHowToCategory(category) {
  activeHowToCategory = category;
  renderHowToView();
}

export function onHowToSearch(query) {
  activeHowToSearchQuery = query;
  renderHowToView();
  // Keep focus in input
  const input = document.getElementById('howto-search-input');
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
}

export function seekHowToScene(startSeconds) {
  const player = document.getElementById('howto-view-player');
  if (player) {
    player.currentTime = startSeconds;
    player.playbackRate = activeHowToSpeed;
    player.play().catch(() => {});
  }
  const theater = document.getElementById('howto-theater-section');
  if (theater) {
    theater.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

export function setHowToSpeed(speed) {
  activeHowToSpeed = speed;
  const player = document.getElementById('howto-view-player');
  if (player) {
    player.playbackRate = speed;
  }
  renderHowToView();
}

export function toggleGuideAccordion(guideId) {
  if (expandedGuideAccordionId === guideId) {
    expandedGuideAccordionId = null;
  } else {
    expandedGuideAccordionId = guideId;
  }
  renderHowToView();
}

export function jumpToViewFromHowTo(viewRoute) {
  if (viewRoute === 'split') {
    window.openSplitViewMode?.('kanban', 'gantt', 'vertical');
  } else {
    window.switchView?.(viewRoute);
  }
}

// =============================================================================
// 3. FLOATING MODAL OVERLAY SUPPORT
// =============================================================================

export function openVideoGuidesModal(guideId = 'kanban') {
  activeVideoGuideId = guideId;
  const overlay = document.getElementById('video-guides-modal-overlay');
  if (!overlay) return;

  renderVideoGuidesSidebar();
  loadVideoGuide(guideId);
  overlay.style.display = 'flex';
}

export function closeVideoGuidesModal() {
  const overlay = document.getElementById('video-guides-modal-overlay');
  if (overlay) overlay.style.display = 'none';

  const videoEl = document.getElementById('video-guide-player');
  if (videoEl) {
    videoEl.pause();
  }
}

export function loadVideoGuide(guideId) {
  activeVideoGuideId = guideId;
  const item = VIDEO_GUIDES_DATA.find(g => g.id === guideId) || VIDEO_GUIDES_DATA[0];

  // Update active state in sidebar
  document.querySelectorAll('.video-guide-sidebar-item').forEach(el => {
    el.classList.toggle('active', el.dataset.guideId === guideId);
  });

  const titleEl = document.getElementById('video-guide-title');
  const subtitleEl = document.getElementById('video-guide-subtitle');
  const badgeEl = document.getElementById('video-guide-badge');
  const descEl = document.getElementById('video-guide-desc');
  const player = document.getElementById('video-guide-player');
  const chaptersContainer = document.getElementById('video-guide-chapters');
  const viewJumpBtn = document.getElementById('video-guide-jump-btn');

  if (titleEl) titleEl.innerText = item.fullTitle;
  if (subtitleEl) subtitleEl.innerText = item.subtitle;
  if (badgeEl) badgeEl.innerText = item.badge;
  if (descEl) descEl.innerText = item.description;

  if (viewJumpBtn) {
    viewJumpBtn.onclick = () => {
      closeVideoGuidesModal();
      jumpToViewFromHowTo(item.viewRoute);
    };
  }

  if (player) {
    player.src = item.videoUrl;
    player.poster = item.thumbnailUrl;
    player.load();
  }

  // Render Scene Chapters
  if (chaptersContainer) {
    chaptersContainer.innerHTML = item.scenes.map((s, idx) => `
      <div class="video-scene-card" id="scene-card-${s.id}" onclick="window.seekVideoScene(${s.start_s})">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <span style="font-size:11px; font-weight:700; color:var(--brand-amber);">SCENE ${idx + 1} (${s.start_s.toFixed(1)}s)</span>
          <span style="font-size:11px; color:var(--text-muted);">${s.duration_s.toFixed(1)}s</span>
        </div>
        <div style="font-size:12.5px; font-weight:700; color:var(--text-primary); margin-bottom:4px;">${s.title}</div>
        <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4;">${s.narration}</div>
      </div>
    `).join('');
  }
}

export function seekVideoScene(startSeconds) {
  const player = document.getElementById('video-guide-player');
  if (player) {
    player.currentTime = startSeconds;
    player.play().catch(() => {});
  }
}

export function renderVideoGuidesSidebar() {
  const listContainer = document.getElementById('video-guides-list');
  if (!listContainer) return;

  listContainer.innerHTML = VIDEO_GUIDES_DATA.map(g => `
    <div class="video-guide-sidebar-item ${g.id === activeVideoGuideId ? 'active' : ''}" data-guide-id="${g.id}" onclick="window.loadVideoGuide('${g.id}')">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-weight:700; font-size:12.5px; color:var(--text-primary);">${g.title}</span>
        <span style="font-size:10px; font-weight:700; color:var(--brand-amber);">${g.durationFormatted}</span>
      </div>
      <div style="font-size:11px; color:var(--text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:2px;">
        ${g.subtitle}
      </div>
    </div>
  `).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Global Registration on window
if (typeof window !== 'undefined') {
  window.VIDEO_GUIDES_DATA = VIDEO_GUIDES_DATA;
  window.renderHowToView = renderHowToView;
  window.selectHowToGuide = selectHowToGuide;
  window.setHowToCategory = setHowToCategory;
  window.onHowToSearch = onHowToSearch;
  window.seekHowToScene = seekHowToScene;
  window.setHowToSpeed = setHowToSpeed;
  window.toggleGuideAccordion = toggleGuideAccordion;
  window.jumpToViewFromHowTo = jumpToViewFromHowTo;
  window.openVideoGuidesModal = openVideoGuidesModal;
  window.closeVideoGuidesModal = closeVideoGuidesModal;
  window.loadVideoGuide = loadVideoGuide;
  window.seekVideoScene = seekVideoScene;
  window.renderVideoGuidesSidebar = renderVideoGuidesSidebar;
}
