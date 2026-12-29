import type { WorkspaceRocksData } from "../rocks";

export function buildTestRocksData(teamId: string = 'leadership'): WorkspaceRocksData {
  const normTeam = (teamId || 'leadership').toLowerCase();

  if (normTeam === 'engineering') {
    return {
      teamId: 'engineering',
      teamName: 'Engineering & Product',
      teamBadge: 'ENG',
      currentQuarter: 'Q1 2026',
      availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      rocks: [
        {
          id: 'rock_eng_uptime',
          title: 'Achieve 99.99% Edge Platform Uptime SLA',
          description: 'Ensure continuous edge reliability across global PoPs with zero scheduled downtime.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Alex Vance',
          ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_eng_up_1', title: 'Multi-PoP Cloudflare Workers failover verification', status: 'completed', dueDate: '2026-02-15', assigneeName: 'Alex Vance' },
            { id: 'ms_eng_up_2', title: 'D1 global replica read routing integration', status: 'pending', dueDate: '2026-03-25', assigneeName: 'Alex Vance' }
          ],
          comments: [],
          createdAt: '2026-01-02T09:00:00.000Z',
          updatedAt: '2026-02-16T10:00:00.000Z'
        },
        {
          id: 'rock_eng_latency',
          title: 'Sub-50ms Global P99 API Latency Architecture',
          description: 'Optimize edge cache layers, database query paths, and stream serialization to hit P99 < 50ms.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Elena Rostova',
          ownerAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_eng_lat_1', title: 'Edge KV caching for workspace metadata', status: 'completed', dueDate: '2026-02-10', assigneeName: 'Elena Rostova' },
            { id: 'ms_eng_lat_2', title: 'Brotli/Gzip payload compression and streaming parser', status: 'pending', dueDate: '2026-03-20', assigneeName: 'Elena Rostova' }
          ],
          comments: [],
          createdAt: '2026-01-03T10:00:00.000Z',
          updatedAt: '2026-02-10T12:00:00.000Z'
        },
        {
          id: 'rock_eng_soc2',
          title: 'Complete SOC2 Type II Engineering Security Audit',
          description: 'Fulfill all continuous security controls, least-privilege IAM policies, and cryptographic secret rotations.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Marcus Brody',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_eng_soc_1', title: 'Automated secret rotation in CI/CD pipeline', status: 'completed', dueDate: '2026-02-01', assigneeName: 'Marcus Brody' },
            { id: 'ms_eng_soc_2', title: 'Penetration testing remediations completed', status: 'pending', dueDate: '2026-03-15', assigneeName: 'Marcus Brody' }
          ],
          comments: [],
          createdAt: '2026-01-04T09:00:00.000Z',
          updatedAt: '2026-02-01T15:00:00.000Z'
        },
        {
          id: 'rock_eng_qa',
          title: 'Automated E2E Regression CI Suite (Zero P0/P1 Outages)',
          description: 'Deploy comprehensive Playwright/Puppeteer regression suites on all PR merges.',
          type: 'company',
          status: 'on_track',
          ownerName: 'David Chen',
          ownerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-05T08:00:00.000Z',
          updatedAt: '2026-01-20T11:00:00.000Z'
        },
        {
          id: 'rock_eng_do',
          title: 'Refactor legacy WebSocket sync into Cloudflare Durable Objects',
          description: 'Migrate collaborative editing rooms to Durable Objects for atomic distributed state.',
          type: 'individual',
          status: 'on_track',
          ownerName: 'Alex Vance',
          ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-06T10:00:00.000Z',
          updatedAt: '2026-02-05T14:00:00.000Z'
        },
        {
          id: 'rock_eng_hydrate',
          title: 'Ship zero-lag optimistic state hydration for EOS modules',
          description: 'Achieve 0ms instantaneous switching across V/TO, Scorecard, and Rocks.',
          type: 'individual',
          status: 'complete',
          ownerName: 'Elena Rostova',
          ownerAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=faces',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-07T11:00:00.000Z',
          updatedAt: '2026-02-18T16:00:00.000Z'
        }
      ]
    };
  }

  if (normTeam === 'marketing') {
    return {
      teamId: 'marketing',
      teamName: 'Growth & Marketing',
      teamBadge: 'MKT',
      currentQuarter: 'Q1 2026',
      availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      rocks: [
        {
          id: 'rock_mkt_mql',
          title: 'Scale Inbound Organic Pipeline to 10,000 MQLs/month',
          description: 'Launch programmatic content clusters, technical engineering tutorials, and enterprise SEO.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Jessica Miller',
          ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_mkt_mql_1', title: 'SEO topic cluster architecture launched', status: 'completed', dueDate: '2026-01-31', assigneeName: 'Jessica Miller' },
            { id: 'ms_mkt_mql_2', title: 'Interactive ROI calculator published', status: 'pending', dueDate: '2026-03-15', assigneeName: 'Jessica Miller' }
          ],
          comments: [],
          createdAt: '2026-01-02T09:00:00.000Z',
          updatedAt: '2026-02-01T10:00:00.000Z'
        },
        {
          id: 'rock_mkt_cac',
          title: 'Drive Blended Customer Acquisition Cost (CAC) below $85',
          description: 'Optimize high-intent search campaigns, cut low-performing display, and scale partner referrals.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Liam Bennett',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_mkt_cac_1', title: 'LinkedIn ABM campaign refinement', status: 'completed', dueDate: '2026-02-15', assigneeName: 'Liam Bennett' },
            { id: 'ms_mkt_cac_2', title: 'Affiliate channel onboarding', status: 'pending', dueDate: '2026-03-20', assigneeName: 'Liam Bennett' }
          ],
          comments: [],
          createdAt: '2026-01-03T11:00:00.000Z',
          updatedAt: '2026-02-15T14:00:00.000Z'
        },
        {
          id: 'rock_mkt_community',
          title: 'Launch Developer Advocacy Hub & Open Source Templates',
          description: 'Empower developers with pre-built agile sprint templates, MCP server connectors, and live community demos.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Sarah Jenkins',
          ownerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-04T09:00:00.000Z',
          updatedAt: '2026-01-25T11:00:00.000Z'
        },
        {
          id: 'rock_mkt_trial',
          title: 'Achieve 40% Growth in Enterprise Free-to-Paid Trials',
          description: 'Remove friction from trial signup and streamline time-to-first-value inside the first 10 minutes.',
          type: 'company',
          status: 'off_track',
          ownerName: 'Jessica Miller',
          ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-05T09:00:00.000Z',
          updatedAt: '2026-02-10T12:00:00.000Z'
        },
        {
          id: 'rock_mkt_case',
          title: 'Publish 12 high-authority technical benchmark studies',
          description: 'Draft real-world case studies detailing engineering velocity gains with PMTool.',
          type: 'individual',
          status: 'on_track',
          ownerName: 'Liam Bennett',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-06T10:00:00.000Z',
          updatedAt: '2026-02-05T13:00:00.000Z'
        },
        {
          id: 'rock_mkt_demo',
          title: 'Deploy interactive PMTool live demo playground',
          description: 'Create zero-auth playground sandbox where prospects can test sprint boards in 30 seconds.',
          type: 'individual',
          status: 'complete',
          ownerName: 'Sarah Jenkins',
          ownerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-07T11:00:00.000Z',
          updatedAt: '2026-02-19T10:00:00.000Z'
        }
      ]
    };
  }

  if (normTeam === 'sales') {
    return {
      teamId: 'sales',
      teamName: 'Sales & Revenue',
      teamBadge: 'REV',
      currentQuarter: 'Q1 2026',
      availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      rocks: [
        {
          id: 'rock_sales_arr',
          title: 'Deliver $3.2M Closed-Won Enterprise ARR in Q1',
          description: 'Focus sales capacity on high-probability mid-market and enterprise deals in EMEA and North America.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Rachel Green',
          ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_sales_arr_1', title: 'Close 8 Tier-1 Fortune 500 contracts', status: 'pending', dueDate: '2026-03-15', assigneeName: 'Rachel Green' },
            { id: 'ms_sales_arr_2', title: 'Expand EMEA partner reseller network', status: 'pending', dueDate: '2026-03-31', assigneeName: 'Rachel Green' }
          ],
          comments: [],
          createdAt: '2026-01-02T09:00:00.000Z',
          updatedAt: '2026-02-10T11:00:00.000Z'
        },
        {
          id: 'rock_sales_velocity',
          title: 'Shorten Sales Cycle Velocity from 45 to 28 Days',
          description: 'Accelerate standard procurement reviews, security questionnaire turnarounds, and POC execution.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Daniel Morales',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_sales_vel_1', title: 'Streamlined security & compliance packet published', status: 'completed', dueDate: '2026-01-25', assigneeName: 'Daniel Morales' },
            { id: 'ms_sales_vel_2', title: 'Standard enterprise MSA contract turnaround < 48h', status: 'pending', dueDate: '2026-03-10', assigneeName: 'Daniel Morales' }
          ],
          comments: [],
          createdAt: '2026-01-03T10:00:00.000Z',
          updatedAt: '2026-01-25T14:00:00.000Z'
        },
        {
          id: 'rock_sales_nrr',
          title: 'Achieve 125% Net Revenue Retention Across Tier-1 Accounts',
          description: 'Drive expansion seats, add-on security suites, and dedicated edge SLAs across existing accounts.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Rachel Green',
          ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-04T09:00:00.000Z',
          updatedAt: '2026-02-05T10:00:00.000Z'
        },
        {
          id: 'rock_sales_sdr',
          title: 'Build Out Outbound SDR Team with 85% Quota Attainment',
          description: 'Ramp 4 new outbound SDRs with playbooks focused on engineering leaders and PMOs.',
          type: 'company',
          status: 'off_track',
          ownerName: 'Daniel Morales',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-05T09:00:00.000Z',
          updatedAt: '2026-02-12T15:00:00.000Z'
        },
        {
          id: 'rock_sales_poc',
          title: 'Automate self-service custom POC environment spinning',
          description: 'Allow account executives to provision isolated client POCs in under 3 minutes.',
          type: 'individual',
          status: 'on_track',
          ownerName: 'Daniel Morales',
          ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-06T10:00:00.000Z',
          updatedAt: '2026-02-01T12:00:00.000Z'
        },
        {
          id: 'rock_sales_pitch',
          title: 'Standardize demo script for C-level executive buyers',
          description: 'Build polished 15-minute executive pitch highlighting team alignment and real-time velocity.',
          type: 'individual',
          status: 'complete',
          ownerName: 'Rachel Green',
          ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-07T11:00:00.000Z',
          updatedAt: '2026-02-20T17:00:00.000Z'
        }
      ]
    };
  }

  if (normTeam === 'operations') {
    return {
      teamId: 'operations',
      teamName: 'Operations & People',
      teamBadge: 'OPS',
      currentQuarter: 'Q1 2026',
      availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
      rocks: [
        {
          id: 'rock_ops_enps',
          title: 'Maintain 90+ Employee eNPS and Zero Regrettable Attrition',
          description: 'Establish regular pulse checks, clear career growth ladders, and proactive retention reviews.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Karen Phillips',
          ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_ops_enps_1', title: 'Q1 anonymous employee survey rollout', status: 'completed', dueDate: '2026-01-31', assigneeName: 'Karen Phillips' },
            { id: 'ms_ops_enps_2', title: 'Engineering & Sales career ladders published', status: 'pending', dueDate: '2026-03-15', assigneeName: 'Karen Phillips' }
          ],
          comments: [],
          createdAt: '2026-01-02T09:00:00.000Z',
          updatedAt: '2026-02-01T11:00:00.000Z'
        },
        {
          id: 'rock_ops_onboard',
          title: 'Automate 100% Employee Onboarding to Under 24 Hours',
          description: 'Zero-touch identity provisioning, automated hardware ordering, and initial role-based access setup.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Tom Bradley',
          ownerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [
            { id: 'ms_ops_onb_1', title: 'Okta / SCIM single-sign-on automation', status: 'completed', dueDate: '2026-02-15', assigneeName: 'Tom Bradley' },
            { id: 'ms_ops_onb_2', title: 'Standard laptop setup zero-touch imaging', status: 'pending', dueDate: '2026-03-25', assigneeName: 'Tom Bradley' }
          ],
          comments: [],
          createdAt: '2026-01-03T10:00:00.000Z',
          updatedAt: '2026-02-15T16:00:00.000Z'
        },
        {
          id: 'rock_ops_margin',
          title: 'Achieve 48% Gross Operating Margin Target',
          description: 'Consolidate redundant cloud SaaS licenses, renegotiate vendor contracts, and improve cloud unit economics.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Sophie Gibson',
          ownerAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-04T09:00:00.000Z',
          updatedAt: '2026-01-30T10:00:00.000Z'
        },
        {
          id: 'rock_ops_compliance',
          title: 'Complete Annual Legal Compliance & Vendor Risk Matrix Audit',
          description: 'Review DPAs, data privacy certifications, and insurance renewals across all corporate operations.',
          type: 'company',
          status: 'on_track',
          ownerName: 'Karen Phillips',
          ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-05T09:00:00.000Z',
          updatedAt: '2026-02-05T12:00:00.000Z'
        },
        {
          id: 'rock_ops_expense',
          title: 'Deploy automated expense and corporate travel management',
          description: 'Migrate legacy reimbursements to virtual cards with automated receipt matching.',
          type: 'individual',
          status: 'complete',
          ownerName: 'Tom Bradley',
          ownerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-06T10:00:00.000Z',
          updatedAt: '2026-02-18T14:00:00.000Z'
        },
        {
          id: 'rock_ops_mentor',
          title: 'Launch internal leadership mentorship cohort program',
          description: 'Pair high-potential engineers and managers with executive mentors across the organization.',
          type: 'individual',
          status: 'on_track',
          ownerName: 'Karen Phillips',
          ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
          team: 'Operations & People',
          teamBadge: 'OPS',
          dueDate: '2026-03-31',
          quarter: 'Q1 2026',
          milestones: [],
          comments: [],
          createdAt: '2026-01-07T11:00:00.000Z',
          updatedAt: '2026-02-20T11:00:00.000Z'
        }
      ]
    };
  }

  // Fallback: Leadership Team
  return {
    teamId: 'leadership',
    teamName: 'Leadership Team',
    teamBadge: 'LT',
    currentQuarter: 'Q1 2026',
    availableQuarters: ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026'],
    rocks: [
      {
        id: 'rock_crm',
        title: 'Complete CRM implementation and team training',
        description: 'Implement new CRM system across sales & client teams with comprehensive training and adoption milestones.',
        type: 'company',
        status: 'on_track',
        ownerName: 'Amanda WeaverY',
        ownerAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [
          {
            id: 'ms_crm_1',
            title: 'System architecture & data schema configured',
            status: 'completed',
            dueDate: '2026-02-15',
            assigneeName: 'Amanda WeaverY'
          },
          {
            id: 'ms_crm_2',
            title: 'Team training sessions and full rollout',
            status: 'pending',
            dueDate: '2026-03-31',
            assigneeName: 'Amanda WeaverY'
          }
        ],
        comments: [
          {
            id: 'cmt_crm_1',
            userName: 'Amanda WeaverY',
            userAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces',
            text: 'Data migration completed successfully. Training sessions scheduled for next week.',
            createdAt: '2026-02-16T10:00:00.000Z'
          }
        ],
        createdAt: '2026-01-02T09:00:00.000Z',
        updatedAt: '2026-02-16T10:00:00.000Z'
      },
      {
        id: 'rock_hire',
        title: 'Complete Q4 hiring plan - 4 strategic roles',
        description: 'Recruit and onboard 4 core leadership and engineering positions to drive product scale.',
        type: 'company',
        status: 'on_track',
        ownerName: 'Chris Carpenter',
        ownerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [],
        comments: [],
        createdAt: '2026-01-03T11:00:00.000Z',
        updatedAt: '2026-01-20T14:30:00.000Z'
      },
      {
        id: 'rock_pm',
        title: 'Implement new project management system',
        description: 'Deploy PMTool enterprise workspace and train department leads on agile sprint cadences.',
        type: 'company',
        status: 'on_track',
        ownerName: 'Michael Simpson',
        ownerAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [],
        comments: [],
        createdAt: '2026-01-04T09:00:00.000Z',
        updatedAt: '2026-01-22T16:00:00.000Z'
      },
      {
        id: 'rock_rev',
        title: 'Hit $2.5M in new business revenue Q4!',
        description: 'Scale enterprise inbound pipeline and accelerate tier-1 mid-market conversion.',
        type: 'company',
        status: 'on_track',
        ownerName: 'Sandra Hawkins',
        ownerAvatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [
          {
            id: 'ms_rev_1',
            title: 'Close 15 Enterprise accounts',
            status: 'pending',
            dueDate: '2026-03-15',
            assigneeName: 'Sandra Hawkins'
          },
          {
            id: 'ms_rev_2',
            title: 'Expand existing mid-market upsells',
            status: 'pending',
            dueDate: '2026-03-31',
            assigneeName: 'Sandra Hawkins'
          }
        ],
        comments: [],
        createdAt: '2026-01-02T10:00:00.000Z',
        updatedAt: '2026-01-20T11:00:00.000Z'
      },
      {
        id: 'rock_cost',
        title: 'Achieve 15% cost reduction target',
        description: 'Audit cloud infrastructure, renegotiate vendor contracts, and eliminate redundant software licenses.',
        type: 'company',
        status: 'off_track',
        ownerName: 'Sophie Gibson',
        ownerAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [
          {
            id: 'ms_cost_1',
            title: 'Vendor contract renegotiations',
            status: 'pending',
            dueDate: '2026-02-28',
            assigneeName: 'Sophie Gibson'
          },
          {
            id: 'ms_cost_2',
            title: 'Cloud infrastructure rightsizing',
            status: 'pending',
            dueDate: '2026-03-31',
            assigneeName: 'Sophie Gibson'
          }
        ],
        comments: [
          {
            id: 'cmt_cost_1',
            userName: 'Sophie Gibson',
            userAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=faces',
            text: 'Vendor negotiations taking longer than expected. Raised as IDS issue for leadership.',
            createdAt: '2026-02-10T14:20:00.000Z'
          }
        ],
        createdAt: '2026-01-05T08:30:00.000Z',
        updatedAt: '2026-02-10T14:20:00.000Z'
      },
      {
        id: 'rock_brand',
        title: 'Launch new Brand Strategy service line',
        description: 'Package advisory offering, finalize sales collaterals, and execute pilot launch campaign.',
        type: 'company',
        status: 'on_track',
        ownerName: 'Sylvia Thompson',
        ownerAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces',
        team: 'Leadership team',
        teamBadge: 'LT',
        dueDate: '2026-03-31',
        quarter: 'Q1 2026',
        milestones: [
          {
            id: 'ms_brand_1',
            title: 'Market positioning and client interviews',
            status: 'completed',
            dueDate: '2026-01-30',
            assigneeName: 'Sylvia Thompson'
          },
          {
            id: 'ms_brand_2',
            title: 'Collateral, sales deck and pricing matrix',
            status: 'pending',
            dueDate: '2026-02-28',
            assigneeName: 'Sylvia Thompson'
          },
          {
            id: 'ms_brand_3',
            title: 'Go-to-market pilot campaign',
            status: 'pending',
            dueDate: '2026-03-31',
            assigneeName: 'Sylvia Thompson'
          }
        ],
        comments: [
          {
            id: 'cmt_brand_1',
            userName: 'Sylvia Thompson',
            userAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces',
            text: 'First milestone completed on time. Client feedback is very promising.',
            createdAt: '2026-01-31T09:15:00.000Z'
          }
        ],
        createdAt: '2026-01-04T09:00:00.000Z',
        updatedAt: '2026-01-31T09:15:00.000Z'
      }
    ]
  };
}


