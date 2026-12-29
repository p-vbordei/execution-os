export function buildTestVisionData(teamId: string = 'leadership') {
  const normTeam = (teamId || 'leadership').toLowerCase();

  const baseVision = {
    coreValues: [
      {
        id: 'cv_1',
        title: 'Client Success First',
        description: 'We measure our success by our clients\' results, not our awards'
      },
      {
        id: 'cv_2',
        title: 'Go the extra mile',
        description: 'We go the extra mile for our customers and team members.'
      },
      {
        id: 'cv_3',
        title: 'Think and act like an owner',
        description: 'Take proactive accountability, solve root causes, and focus on long-term value.'
      }
    ],
    coreFocus: {
      purpose: 'We exist to help mid-market B2B companies scale profitably through disciplined execution, real-time edge architecture, and operational clarity.',
      niche: 'Mid-market & enterprise product companies ($10M-$100M revenue) who need zero-latency collaboration, resilient edge state, and EOS cadence execution.'
    },
    tenYearTarget: 'The most respected B2B marketing agency and execution platform globally | 10,000+ organizations | $60M ARR | 150 team members | 99.999% platform uptime | 70+ Net Promoter Score',
    marketingStrategy: {
      targetMarket: 'Distributed software and product companies with 20-500 engineers & operators.\nDecision-makers: CTOs, VPs of Engineering, COOs, Heads of Product.\nKey pains: JIRA/Asana bloat, slow sync latency, disconnect between high-level vision and sprint tasks.',
      uniques: [
        {
          id: 'uq_1',
          title: 'Sub-50ms Global Edge State',
          description: 'Powered by Cloudflare Workers isolates and Yjs CRDTs for instantaneous multi-user collaborative synchronization without server cold starts.'
        },
        {
          id: 'uq_2',
          title: 'Native EOS Framework',
          description: 'Seamless integration of Vision (V/TO), 13-Week Scorecards, Quarterly Rocks, and Level 10 pulse runner directly tied to board swimlanes.'
        },
        {
          id: 'uq_3',
          title: 'Zero-Bloat Developer UX',
          description: 'Ultra-fast keyboard navigation, markdown-native issue tracking, real-time whiteboarding, and isolated multi-tenant architecture.'
        }
      ],
      provenProcess: '1. Workspace Discovery -> 2. Edge Migration & Import -> 3. EOS Team Alignment -> 4. Sprint Cadence Automation',
      guarantee: 'Sub-50ms sync latency and 99.99% availability backed by enterprise SLA or full month service credit.'
    },
    threeYearPicture: {
      futureDate: 'Aug 10, 2028',
      revenue: {
        label: 'Revenue',
        value: '$20m'
      },
      profit: {
        label: 'Operating Margin',
        value: '$4m'
      },
      measurables: [
        { id: 'ms_1', label: 'Client Retention', badge: '%', target: '>= 90' },
        { id: 'ms_2', label: 'Active Orgs', badge: '#', target: '1,200+' },
        { id: 'ms_3', label: 'Net Promoter Score', badge: 'NPS', target: '>= 70' }
      ],
      whatDoesItLookLike: [
        { id: 'look_1', text: 'Team of 45–50 high performers across Engineering, GTM, and Ops', done: false },
        { id: 'look_2', text: 'Recognized as the premier edge-native project operating system for fast teams', done: false },
        { id: 'look_3', text: 'Global edge footprint with sub-40ms P99 latency across all continents', done: false },
        { id: 'look_4', text: 'Self-serve enterprise onboarding with SOC2 Type II compliance', done: true },
        { id: 'look_5', text: 'Profitable cash-flow positive unit economics with <12mo payback period', done: false }
      ]
    }
  };

  if (normTeam === 'engineering') {
    return {
      teamId: 'engineering',
      teamName: 'Engineering & Product',
      teamBadge: 'ENG',
      useWithAllTeams: true,
      ...baseVision,
      traction: {
        oneYearPlan: {
          futureDate: 'Dec 31, 2026',
          revenue: {
            label: 'R&D Budget',
            value: '$4.2m'
          },
          profit: {
            label: 'Cost Efficiency (26%)',
            value: '$1.1m'
          },
          measurables: [
            { id: 'oy_eng_1', label: 'System SLA Uptime', badge: '%', target: '>= 99.99%' },
            { id: 'oy_eng_2', label: 'Edge P99 Latency', badge: 'ms', target: '< 40ms' },
            { id: 'oy_eng_3', label: 'Prod Incidents / Qtr', badge: '#', target: '<= 2' },
            { id: 'oy_eng_4', label: 'Deployment Freq', badge: '#/wk', target: '>= 15' }
          ],
          goals: [
            { id: 'g_eng_1', text: 'Complete Yjs v2 CRDT collaborative engine migration across all boards', done: false },
            { id: 'g_eng_2', text: 'Implement multi-region Cloudflare KV & D1 read replica failover mesh', done: false },
            { id: 'g_eng_3', text: 'Zero-trust end-to-end audit logging & SOC2 Type II security controls', done: false },
            { id: 'g_eng_4', text: 'Automated load testing pipeline with k6 isolate benchmark suites', done: true },
            { id: 'g_eng_5', text: 'Developer documentation portal and public REST/MCP API v1', done: false }
          ]
        },
        quarterlyRocks: {
          futureDate: 'Sep 30, 2026',
          rocks: [
            { id: 'rk_eng_1', title: 'Complete Edge D1 Sync & Zero-Trust Migration', owner: 'Vlad', status: 'on_track' },
            { id: 'rk_eng_2', title: 'Deploy Yjs CRDT real-time multi-cursor isolate sync', owner: 'Vlad', status: 'complete' },
            { id: 'rk_eng_3', title: 'Edge isolate rate-limiting & DDoS mitigation policy', owner: 'Marcus', status: 'on_track' },
            { id: 'rk_eng_4', title: 'Continuous automated canary deployments on Cloudflare Workers', owner: 'Sophie', status: 'on_track' }
          ]
        },
        issuesList: [
          { id: 'iss_eng_1', priority: 1, text: 'WebSocket reconnection bursts causing isolate memory pressure under peak load', owner: 'Vlad', status: 'in_progress' },
          { id: 'iss_eng_2', priority: 2, text: 'Schema migration rollbacks need automated snapshot tests in CI', owner: 'Marcus', status: 'open' },
          { id: 'iss_eng_3', priority: 3, text: 'Cold-start latency optimization on R2 asset signed URL generation', owner: 'Sophie', status: 'open' }
        ]
      }
    };
  }

  if (normTeam === 'marketing') {
    return {
      teamId: 'marketing',
      teamName: 'Growth & Marketing',
      teamBadge: 'MKT',
      useWithAllTeams: true,
      ...baseVision,
      traction: {
        oneYearPlan: {
          futureDate: 'Dec 31, 2026',
          revenue: {
            label: 'Pipeline Generated',
            value: '$6.5m'
          },
          profit: {
            label: 'Blended CAC',
            value: '<$2,800'
          },
          measurables: [
            { id: 'oy_mkt_1', label: 'Inbound MQLs / Mo', badge: '#', target: '>= 140' },
            { id: 'oy_mkt_2', label: 'Demo Conversion Rate', badge: '%', target: '>= 3.8%' },
            { id: 'oy_mkt_3', label: 'Organic Search Traffic', badge: 'k/mo', target: '>= 45k' },
            { id: 'oy_mkt_4', label: 'Brand Search Lift', badge: '%', target: '+85%' }
          ],
          goals: [
            { id: 'g_mkt_1', text: 'Launch PLG product-led growth trial onboarding sequence and email nurture', done: false },
            { id: 'g_mkt_2', text: 'Publish State of Edge Computing industry benchmark report with TechCrunch feature', done: false },
            { id: 'g_mkt_3', text: 'Host quarterly virtual B2B summit with 1,500+ registered engineering leaders', done: false },
            { id: 'g_mkt_4', text: 'Establish SEO category authority for enterprise isolate collaboration tooling', done: true },
            { id: 'g_mkt_5', text: 'Automate attribution scoring across paid, organic search and LinkedIn outbound', done: false }
          ]
        },
        quarterlyRocks: {
          futureDate: 'Sep 30, 2026',
          rocks: [
            { id: 'rk_mkt_1', title: 'Launch AI-driven marketing analytics reporting dashboard', owner: 'Alice', status: 'on_track' },
            { id: 'rk_mkt_2', title: 'Redesign marketing website & case studies showcase', owner: 'Alice', status: 'complete' },
            { id: 'rk_mkt_3', title: 'Publish State of Edge Computing Report', owner: 'Sophie', status: 'on_track' },
            { id: 'rk_mkt_4', title: 'Scale Google Search & LinkedIn ABM ad campaigns', owner: 'Philipp', status: 'off_track' }
          ]
        },
        issuesList: [
          { id: 'iss_mkt_1', priority: 1, text: 'Low demo conversion from mobile traffic on marketing landing page', owner: 'Alice', status: 'in_progress' },
          { id: 'iss_mkt_2', priority: 2, text: 'Content production bottleneck for technical customer engineering stories', owner: 'Sophie', status: 'open' },
          { id: 'iss_mkt_3', priority: 3, text: 'CRM sync delay with HubSpot webhook ingestion for instant sales alert', owner: 'Philipp', status: 'open' }
        ]
      }
    };
  }

  if (normTeam === 'sales') {
    return {
      teamId: 'sales',
      teamName: 'Sales & Revenue',
      teamBadge: 'REV',
      useWithAllTeams: true,
      ...baseVision,
      traction: {
        oneYearPlan: {
          futureDate: 'Dec 31, 2026',
          revenue: {
            label: 'Closed-Won ARR',
            value: '$12.0m'
          },
          profit: {
            label: 'Gross Margin',
            value: '78% ($9.3m)'
          },
          measurables: [
            { id: 'oy_sal_1', label: 'Average Contract Value', badge: '$', target: '$85k' },
            { id: 'oy_sal_2', label: 'Opportunity Win Rate', badge: '%', target: '>= 32%' },
            { id: 'oy_sal_3', label: 'Sales Cycle Length', badge: 'days', target: '<= 42d' },
            { id: 'oy_sal_4', label: 'New Enterprise Logos', badge: '#', target: '>= 35' }
          ],
          goals: [
            { id: 'g_sal_1', text: 'Close 35 new Mid-Market and Enterprise customer logos', done: false },
            { id: 'g_sal_2', text: 'Establish dedicated SDR outbound hunting cadence with 60 calls/rep/day', done: false },
            { id: 'g_sal_3', text: 'Launch Partner & Referral affiliate program with 15 systems integrators', done: false },
            { id: 'g_sal_4', text: 'Roll out consultative EOS-aligned sales qualification playbook', done: true },
            { id: 'g_sal_5', text: 'Implement automated CPQ contract generation and electronic signature', done: false }
          ]
        },
        quarterlyRocks: {
          futureDate: 'Sep 30, 2026',
          rocks: [
            { id: 'rk_sal_1', title: 'Hit $2.5M in new business revenue Q4', owner: 'Sandra', status: 'on_track' },
            { id: 'rk_sal_2', title: 'Close 15 Enterprise accounts pilot agreements', owner: 'Sandra', status: 'complete' },
            { id: 'rk_sal_3', title: 'Expand existing mid-market account upsells by 25%', owner: 'Michael', status: 'on_track' },
            { id: 'rk_sal_4', title: 'Roll out enterprise procurement security whitepaper', owner: 'Amanda', status: 'on_track' }
          ]
        },
        issuesList: [
          { id: 'iss_sal_1', priority: 1, text: 'Enterprise procurement security questionnaire turnaround takes 3+ weeks', owner: 'Amanda', status: 'in_progress' },
          { id: 'iss_sal_2', priority: 2, text: 'Prospect confusion between single-tenant isolation vs shared tenancy', owner: 'Sandra', status: 'open' },
          { id: 'iss_sal_3', priority: 3, text: 'Need updated battle cards against legacy Jira/Asana competitors', owner: 'Michael', status: 'open' }
        ]
      }
    };
  }

  if (normTeam === 'operations') {
    return {
      teamId: 'operations',
      teamName: 'Operations & People',
      teamBadge: 'OPS',
      useWithAllTeams: true,
      ...baseVision,
      traction: {
        oneYearPlan: {
          futureDate: 'Dec 31, 2026',
          revenue: {
            label: 'Operating Margin',
            value: '22%'
          },
          profit: {
            label: 'Cloud Efficiency',
            value: '< 8% ARR'
          },
          measurables: [
            { id: 'oy_ops_1', label: 'Key Talent Retention', badge: '%', target: '>= 94%' },
            { id: 'oy_ops_2', label: 'Employee NPS (eNPS)', badge: 'eNPS', target: '>= 72' },
            { id: 'oy_ops_3', label: 'Time-to-Hire', badge: 'days', target: '<= 25d' },
            { id: 'oy_ops_4', label: 'Onboarding 30-day CSAT', badge: '%', target: '>= 96%' }
          ],
          goals: [
            { id: 'g_ops_1', text: 'Complete SOC2 Type II compliance audit and ISO27001 readiness review', done: false },
            { id: 'g_ops_2', text: 'Implement structured engineering & sales career progression leveling ladders', done: false },
            { id: 'g_ops_3', text: 'Consolidate SaaS vendor contracts to save $180k/year in recurring overhead', done: false },
            { id: 'g_ops_4', text: 'Establish bi-weekly Level 10 meeting leadership coaching for managers', done: true },
            { id: 'g_ops_5', text: 'Implement automated employee onboarding & IT zero-touch provisioning', done: false }
          ]
        },
        quarterlyRocks: {
          futureDate: 'Sep 30, 2026',
          rocks: [
            { id: 'rk_ops_1', title: 'Complete Q4 hiring plan - 4 strategic engineering & sales roles', owner: 'Chris', status: 'on_track' },
            { id: 'rk_ops_2', title: 'SaaS vendor contract renegotiations & license audit', owner: 'Sophie', status: 'complete' },
            { id: 'rk_ops_3', title: 'Finalize SOC2 Type II compliance audit report', owner: 'Sophie', status: 'on_track' },
            { id: 'rk_ops_4', title: 'Roll out team performance review & leveling framework', owner: 'Chris', status: 'on_track' }
          ]
        },
        issuesList: [
          { id: 'iss_ops_1', priority: 1, text: 'SaaS tool duplication across departments (Zoom vs Teams, Figma vs Miro)', owner: 'Sophie', status: 'in_progress' },
          { id: 'iss_ops_2', priority: 2, text: 'Inconsistent onboarding documentation for remote contractor hires', owner: 'Chris', status: 'open' },
          { id: 'iss_ops_3', priority: 3, text: 'Payroll compliance complexity in multi-state remote hiring', owner: 'Chris', status: 'open' }
        ]
      }
    };
  }

  // Default: Leadership Team
  return {
    teamId: 'leadership',
    teamName: 'Leadership Team',
    teamBadge: 'LT',
    useWithAllTeams: true,
    ...baseVision,
    traction: {
      oneYearPlan: {
        futureDate: 'Dec 31, 2026',
        revenue: {
          label: 'Revenue',
          value: '$8.5m'
        },
        profit: {
          label: 'Profit (20%)',
          value: '$1.7m'
        },
        measurables: [
          { id: 'oy_1', label: 'New Client Wins', badge: '#', target: '24' },
          { id: 'oy_2', label: 'Average Contract Value', badge: '$', target: '$120k' },
          { id: 'oy_3', label: 'Client NPS', badge: 'NPS', target: '>= 65' }
        ],
        goals: [
          { id: 'g_1', text: 'Rollout automated enterprise onboarding workflow', done: false },
          { id: 'g_2', text: 'Achieve SOC2 Type II compliance certification', done: false },
          { id: 'g_3', text: 'Expand client success team with 4 senior strategists', done: false },
          { id: 'g_4', text: 'Launch AI-driven marketing analytics reporting dashboard', done: true },
          { id: 'g_5', text: 'Establish Chicago regional agency hub', done: false }
        ]
      },
      quarterlyRocks: {
        futureDate: 'Sep 30, 2026',
        rocks: [
          { id: 'rk_1', title: 'Complete Edge D1 Sync & Zero-Trust Migration', owner: 'Vlad', status: 'on_track' },
          { id: 'rk_2', title: 'Deploy EOS V/TO & Sprint Rocks Live in PMTool', owner: 'Vlad', status: 'complete' },
          { id: 'rk_3', title: 'Hire Senior Lifecycle Marketing Director', owner: 'Alice', status: 'on_track' },
          { id: 'rk_4', title: 'Implement Client Self-Serve Portal v1', owner: 'Philipp', status: 'off_track' }
        ]
      },
      issuesList: [
        { id: 'iss_1', priority: 1, text: 'Need streamlined client reporting automated pipeline', owner: 'Vlad', status: 'in_progress' },
        { id: 'iss_2', priority: 2, text: 'Cross-department handoff latency from Sales to Delivery', owner: 'Alice', status: 'open' },
        { id: 'iss_3', priority: 3, text: 'Vendor consolidation for CRM & ABM tools stack', owner: 'Philipp', status: 'open' }
      ]
    }
  };
}


