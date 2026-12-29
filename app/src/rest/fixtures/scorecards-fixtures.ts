import type { ScorecardData } from "../scorecards";
import { DEFAULT_WEEKS } from "../scorecards";

export function buildTestScorecardData(teamId: string = 'leadership'): ScorecardData {
  const normTeam = (teamId || 'leadership').toLowerCase();

  if (normTeam === 'engineering') {
    return {
      teamId: 'engineering',
      teamName: 'Engineering & Product',
      teamBadge: 'ENG',
      cadence: 'weekly',
      timeframe: '13_weeks',
      showChart: true,
      showAverage: true,
      showTotal: true,
      weeks: DEFAULT_WEEKS,
      measurables: [
        {
          id: 'ms_eng_1',
          title: 'System Availability SLA',
          description: 'Percentage of time all Cloudflare edge isolates, D1 read replicas and WebSocket runners were operational.',
          type: 'percentage',
          unit: '%',
          operator: '>=',
          target: 99.99,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_founder_demo',
            name: 'Vlad',
            avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#10b981',
          activeInChart: true,
          entries: {
            '2026-01-26': 99.99, '2026-01-19': 99.98, '2026-01-12': 99.99, '2026-01-05': 99.95,
            '2025-12-29': 99.99, '2025-12-22': 99.97, '2025-12-15': 99.99, '2025-12-08': 99.98,
            '2025-12-01': 99.94, '2025-11-24': 99.99, '2025-11-17': 99.99, '2025-11-10': 99.98, '2025-11-03': 99.99
          }
        },
        {
          id: 'ms_eng_2',
          title: 'P99 Edge Latency',
          description: '99th percentile response latency in milliseconds measured across global Cloudflare edge POPs.',
          type: 'number',
          unit: 'ms',
          operator: '<',
          target: 40,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_founder_demo',
            name: 'Vlad',
            avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#3b82f6',
          activeInChart: true,
          entries: {
            '2026-01-26': 34, '2026-01-19': 36, '2026-01-12': 38, '2026-01-05': 42,
            '2025-12-29': 35, '2025-12-22': 37, '2025-12-15': 39, '2025-12-08': 38,
            '2025-12-01': 44, '2025-11-24': 36, '2025-11-17': 35, '2025-11-10': 38, '2025-11-03': 37
          }
        },
        {
          id: 'ms_eng_3',
          title: 'Open Critical Bugs',
          description: 'Count of Sev-1 / Sev-2 production defects pending fix and QA verification.',
          type: 'number',
          unit: '#',
          operator: '<=',
          target: 0,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_marcus_vance',
            name: 'Marcus Vance',
            avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#ef4444',
          activeInChart: true,
          entries: {
            '2026-01-26': 0, '2026-01-19': 1, '2026-01-12': 0, '2026-01-05': 2,
            '2025-12-29': 0, '2025-12-22': 0, '2025-12-15': 1, '2025-12-08': 0,
            '2025-12-01': 2, '2025-11-24': 0, '2025-11-17': 0, '2025-11-10': 1, '2025-11-03': 0
          }
        },
        {
          id: 'ms_eng_4',
          title: 'PR Review Turnaround',
          description: 'Average hours from pull request submission to first approved senior review.',
          type: 'number',
          unit: 'hrs',
          operator: '<=',
          target: 6,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_sophie',
            name: 'Sophie Gibson',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#f59e0b',
          activeInChart: false,
          entries: {
            '2026-01-26': 4.5, '2026-01-19': 5.2, '2026-01-12': 4.8, '2026-01-05': 6.8,
            '2025-12-29': 5.0, '2025-12-22': 5.4, '2025-12-15': 4.9, '2025-12-08': 5.1,
            '2025-12-01': 6.2, '2025-11-24': 4.8, '2025-11-17': 4.2, '2025-11-10': 5.0, '2025-11-03': 4.6
          }
        },
        {
          id: 'ms_eng_5',
          title: 'Weekly Production Deployments',
          description: 'Total number of automated production isolate releases shipped through CI/CD.',
          type: 'number',
          unit: '#',
          operator: '>=',
          target: 15,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_sophie',
            name: 'Sophie Gibson',
            avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#8b5cf6',
          activeInChart: false,
          entries: {
            '2026-01-26': 22, '2026-01-19': 19, '2026-01-12': 24, '2026-01-05': 16,
            '2025-12-29': 18, '2025-12-22': 20, '2025-12-15': 21, '2025-12-08': 19,
            '2025-12-01': 17, '2025-11-24': 18, '2025-11-17': 22, '2025-11-10': 19, '2025-11-03': 20
          }
        },
        {
          id: 'ms_eng_6',
          title: 'Automated Test Coverage',
          description: 'Combined unit, integration, and isolate test suite statement coverage.',
          type: 'percentage',
          unit: '%',
          operator: '>=',
          target: 88,
          cadence: 'weekly',
          team: 'Engineering & Product',
          teamBadge: 'ENG',
          owner: {
            id: 'usr_marcus_vance',
            name: 'Marcus Vance',
            avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces'
          },
          color: '#06b6d4',
          activeInChart: false,
          entries: {
            '2026-01-26': 91.5, '2026-01-19': 91.2, '2026-01-12': 90.8, '2026-01-05': 89.5,
            '2025-12-29': 89.2, '2025-12-22': 88.9, '2025-12-15': 88.4, '2025-12-08': 88.0,
            '2025-12-01': 87.5, '2025-11-24': 87.2, '2025-11-17': 86.8, '2025-11-10': 86.5, '2025-11-03': 86.0
          }
        }
      ]
    };
  }

  if (normTeam === 'marketing') {
    return {
      teamId: 'marketing',
      teamName: 'Growth & Marketing',
      teamBadge: 'MKT',
      cadence: 'weekly',
      timeframe: '13_weeks',
      showChart: true,
      showAverage: true,
      showTotal: true,
      weeks: DEFAULT_WEEKS,
      measurables: [
        {
          id: 'ms_mkt_1',
          title: 'Inbound MQLs',
          description: 'Marketing Qualified Leads that completed product tour or booked executive demo.',
          type: 'number',
          unit: '#',
          operator: '>=',
          target: 35,
          cadence: 'weekly',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          owner: { id: 'usr_alice', name: 'Alice', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces' },
          color: '#f97316',
          activeInChart: true,
          entries: {
            '2026-01-26': 42, '2026-01-19': 38, '2026-01-12': 36, '2026-01-05': 31,
            '2025-12-29': 34, '2025-12-22': 29, '2025-12-15': 38, '2025-12-08': 35,
            '2025-12-01': 32, '2025-11-24': 30, '2025-11-17': 33, '2025-11-10': 28, '2025-11-03': 30
          }
        },
        {
          id: 'ms_mkt_2',
          title: 'Organic Search Visitors',
          description: 'Unique monthly organic visitors across technical documentation and blog guides.',
          type: 'number',
          unit: 'visits',
          operator: '>=',
          target: 12000,
          cadence: 'weekly',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          owner: { id: 'usr_alice', name: 'Alice', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=64&h=64&fit=crop&crop=faces' },
          color: '#3b82f6',
          activeInChart: true,
          entries: {
            '2026-01-26': 14200, '2026-01-19': 13800, '2026-01-12': 13100, '2026-01-05': 11900,
            '2025-12-29': 12400, '2025-12-22': 10800, '2025-12-15': 12900, '2025-12-08': 12200,
            '2025-12-01': 11500, '2025-11-24': 11100, '2025-11-17': 11800, '2025-11-10': 10500, '2025-11-03': 10900
          }
        },
        {
          id: 'ms_mkt_3',
          title: 'Demo Request Conversion Rate',
          description: 'Percentage of website visitors booking an enterprise discovery call.',
          type: 'percentage',
          unit: '%',
          operator: '>=',
          target: 4.0,
          cadence: 'weekly',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          owner: { id: 'usr_philipp', name: 'Philipp', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces' },
          color: '#10b981',
          activeInChart: true,
          entries: {
            '2026-01-26': 4.4, '2026-01-19': 4.1, '2026-01-12': 3.9, '2026-01-05': 3.6,
            '2025-12-29': 4.0, '2025-12-22': 3.4, '2025-12-15': 4.2, '2025-12-08': 4.1,
            '2025-12-01': 3.8, '2025-11-24': 3.7, '2025-11-17': 3.9, '2025-11-10': 3.5, '2025-11-03': 3.6
          }
        },
        {
          id: 'ms_mkt_4',
          title: 'Blended CAC ($)',
          description: 'Fully loaded customer acquisition cost including ad spend and outbound tooling.',
          type: 'currency',
          unit: '$',
          operator: '<=',
          target: 2600,
          cadence: 'weekly',
          team: 'Growth & Marketing',
          teamBadge: 'MKT',
          owner: { id: 'usr_philipp', name: 'Philipp', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces' },
          color: '#ec4899',
          activeInChart: false,
          entries: {
            '2026-01-26': 2350, '2026-01-19': 2420, '2026-01-12': 2510, '2026-01-05': 2780,
            '2025-12-29': 2480, '2025-12-22': 2850, '2025-12-15': 2390, '2025-12-08': 2440,
            '2025-12-01': 2620, '2025-11-24': 2680, '2025-11-17': 2550, '2025-11-10': 2720, '2025-11-03': 2640
          }
        }
      ]
    };
  }

  if (normTeam === 'sales') {
    return {
      teamId: 'sales',
      teamName: 'Sales & Revenue',
      teamBadge: 'REV',
      cadence: 'weekly',
      timeframe: '13_weeks',
      showChart: true,
      showAverage: true,
      showTotal: true,
      weeks: DEFAULT_WEEKS,
      measurables: [
        {
          id: 'ms_sal_1',
          title: 'Outbound SQLs Generated',
          description: 'Sales Qualified Leads verified with BANT criteria and scheduled discovery meetings.',
          type: 'number',
          unit: '#',
          operator: '>=',
          target: 20,
          cadence: 'weekly',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          owner: { id: 'usr_sandra', name: 'Sandra Hawkins', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces' },
          color: '#f97316',
          activeInChart: true,
          entries: {
            '2026-01-26': 26, '2026-01-19': 23, '2026-01-12': 21, '2026-01-05': 18,
            '2025-12-29': 22, '2025-12-22': 16, '2025-12-15': 24, '2025-12-08': 22,
            '2025-12-01': 19, '2025-11-24': 18, '2025-11-17': 21, '2025-11-10': 17, '2025-11-03': 19
          }
        },
        {
          id: 'ms_sal_2',
          title: 'Pipeline Value Created',
          description: 'Total weighted new contract value entered into active deal negotiation stages.',
          type: 'currency',
          unit: '$',
          operator: '>=',
          target: 450000,
          cadence: 'weekly',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          owner: { id: 'usr_sandra', name: 'Sandra Hawkins', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces' },
          color: '#10b981',
          activeInChart: true,
          entries: {
            '2026-01-26': 520000, '2026-01-19': 480000, '2026-01-12': 460000, '2026-01-05': 390000,
            '2025-12-29': 470000, '2025-12-22': 340000, '2025-12-15': 510000, '2025-12-08': 465000,
            '2025-12-01': 430000, '2025-11-24': 415000, '2025-11-17': 445000, '2025-11-10': 380000, '2025-11-03': 410000
          }
        },
        {
          id: 'ms_sal_3',
          title: 'Weekly Closed-Won ARR',
          description: 'Fully signed annual contracts converted in the week.',
          type: 'currency',
          unit: '$',
          operator: '>=',
          target: 180000,
          cadence: 'weekly',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          owner: { id: 'usr_michael', name: 'Michael Simpson', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces' },
          color: '#3b82f6',
          activeInChart: true,
          entries: {
            '2026-01-26': 210000, '2026-01-19': 195000, '2026-01-12': 185000, '2026-01-05': 150000,
            '2025-12-29': 190000, '2025-12-22': 120000, '2025-12-15': 205000, '2025-12-08': 185000,
            '2025-12-01': 165000, '2025-11-24': 160000, '2025-11-17': 175000, '2025-11-10': 140000, '2025-11-03': 160000
          }
        },
        {
          id: 'ms_sal_4',
          title: 'Opportunity Win Rate',
          description: 'Proportion of proposed enterprise contracts accepted and signed.',
          type: 'percentage',
          unit: '%',
          operator: '>=',
          target: 32,
          cadence: 'weekly',
          team: 'Sales & Revenue',
          teamBadge: 'REV',
          owner: { id: 'usr_michael', name: 'Michael Simpson', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=64&h=64&fit=crop&crop=faces' },
          color: '#8b5cf6',
          activeInChart: false,
          entries: {
            '2026-01-26': 36, '2026-01-19': 34, '2026-01-12': 33, '2026-01-05': 29,
            '2025-12-29': 34, '2025-12-22': 28, '2025-12-15': 35, '2025-12-08': 33,
            '2025-12-01': 31, '2025-11-24': 30, '2025-11-17': 32, '2025-11-10': 29, '2025-11-03': 31
          }
        }
      ]
    };
  }

  if (normTeam === 'operations') {
    return {
      teamId: 'operations',
      teamName: 'Operations & People',
      teamBadge: 'OPS',
      cadence: 'weekly',
      timeframe: '13_weeks',
      showChart: true,
      showAverage: true,
      showTotal: true,
      weeks: DEFAULT_WEEKS,
      measurables: [
        {
          id: 'ms_ops_1',
          title: 'Key Talent Retention',
          description: 'Trailing 12-month percentage of core staff remaining with the firm.',
          type: 'percentage',
          unit: '%',
          operator: '>=',
          target: 94,
          cadence: 'weekly',
          team: 'Operations & People',
          teamBadge: 'OPS',
          owner: { id: 'usr_chris', name: 'Chris Carpenter', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces' },
          color: '#10b981',
          activeInChart: true,
          entries: {
            '2026-01-26': 96, '2026-01-19': 96, '2026-01-12': 95, '2026-01-05': 94,
            '2025-12-29': 95, '2025-12-22': 94, '2025-12-15': 96, '2025-12-08': 95,
            '2025-12-01': 94, '2025-11-24': 94, '2025-11-17': 95, '2025-11-10': 93, '2025-11-03': 94
          }
        },
        {
          id: 'ms_ops_2',
          title: 'Time to Hire',
          description: 'Average calendar days from requisition opening to signed offer acceptance.',
          type: 'number',
          unit: 'days',
          operator: '<=',
          target: 25,
          cadence: 'weekly',
          team: 'Operations & People',
          teamBadge: 'OPS',
          owner: { id: 'usr_chris', name: 'Chris Carpenter', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=faces' },
          color: '#3b82f6',
          activeInChart: true,
          entries: {
            '2026-01-26': 21, '2026-01-19': 22, '2026-01-12': 23, '2026-01-05': 28,
            '2025-12-29': 24, '2025-12-22': 29, '2025-12-15': 22, '2025-12-08': 23,
            '2025-12-01': 25, '2025-11-24': 26, '2025-11-17': 24, '2025-11-10': 27, '2025-11-03': 25
          }
        },
        {
          id: 'ms_ops_3',
          title: 'Cloud Infrastructure / Revenue %',
          description: 'Total monthly AWS/Cloudflare computing bill divided by recognized monthly ARR.',
          type: 'percentage',
          unit: '%',
          operator: '<=',
          target: 7.5,
          cadence: 'weekly',
          team: 'Operations & People',
          teamBadge: 'OPS',
          owner: { id: 'usr_sophie', name: 'Sophie Gibson', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces' },
          color: '#06b6d4',
          activeInChart: true,
          entries: {
            '2026-01-26': 6.8, '2026-01-19': 6.9, '2026-01-12': 7.1, '2026-01-05': 7.6,
            '2025-12-29': 7.0, '2025-12-22': 7.9, '2025-12-15': 6.9, '2025-12-08': 7.2,
            '2025-12-01': 7.4, '2025-11-24': 7.5, '2025-11-17': 7.1, '2025-11-10': 7.7, '2025-11-03': 7.3
          }
        }
      ]
    };
  }

  // Default: Leadership Team
  return {
    teamId: 'leadership',
    teamName: 'Leadership Team',
    teamBadge: 'LT',
    cadence: 'weekly',
    timeframe: '13_weeks',
    showChart: true,
    showAverage: true,
    showTotal: true,
    weeks: DEFAULT_WEEKS,
    measurables: [
      {
        id: 'ms_1',
        title: 'New Qualified Leads',
        description: 'Total verified inbound marketing and outbound sales qualified prospects.',
        type: 'number',
        unit: 'N',
        operator: '>=',
        target: 50,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_sophie',
          name: 'Sophie Gibson',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#f97316',
        activeInChart: true,
        entries: {
          '2026-01-26': 65, '2026-01-19': 61, '2026-01-12': 62, '2026-01-05': 59,
          '2025-12-29': 58, '2025-12-22': 51, '2025-12-15': 62, '2025-12-08': 57,
          '2025-12-01': 55, '2025-11-24': 49, '2025-11-17': 51, '2025-11-10': 47, '2025-11-03': 52
        }
      },
      {
        id: 'ms_2',
        title: 'On-Time Project Delivery',
        description: 'Percentage of milestones shipped on or before promised client deadline.',
        type: 'percentage',
        unit: '%',
        operator: '>=',
        target: 95,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_founder_demo',
          name: 'Vlad',
          avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#3b82f6',
        activeInChart: true,
        entries: {
          '2026-01-26': 97, '2026-01-19': 91, '2026-01-12': 97, '2026-01-05': 56,
          '2025-12-29': 90, '2025-12-22': 86, '2025-12-15': 93, '2025-12-08': 94,
          '2025-12-01': 86, '2025-11-24': 43, '2025-11-17': 56, '2025-11-10': 25, '2025-11-03': 95
        }
      },
      {
        id: 'ms_sales_meetings',
        title: 'Sales Meetings Held',
        description: 'Total prospective client and partner pitch meetings held by sales leadership.',
        type: 'number',
        unit: 'N',
        operator: '>=',
        target: 15,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_sandra',
          name: 'Sandra Hawkins',
          avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#eab308',
        activeInChart: true,
        entries: {
          '2026-01-26': 18, '2026-01-19': 16, '2026-01-12': 17, '2026-01-05': 14,
          '2025-12-29': 15, '2025-12-22': 12, '2025-12-15': 18, '2025-12-08': 16,
          '2025-12-01': 15, '2025-11-24': 14, '2025-11-17': 16, '2025-11-10': 13, '2025-11-03': 15
        }
      },
      {
        id: 'ms_3',
        title: 'Weekly Revenue',
        description: 'Total dollar amount of signed contracts and closed won revenue.',
        type: 'currency',
        unit: '$',
        operator: '>=',
        target: 200000,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_savek_hermes',
          name: 'Savek AI',
          avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#10b981',
        activeInChart: true,
        entries: {
          '2026-01-26': 262300, '2026-01-19': 247100, '2026-01-12': 239800, '2026-01-05': 214500,
          '2025-12-29': 225000, '2025-12-22': 208400, '2025-12-15': 245000, '2025-12-08': 228000,
          '2025-12-01': 218000, '2025-11-24': 205000, '2025-11-17': 212000, '2025-11-10': 198000, '2025-11-03': 215000
        }
      },
      {
        id: 'ms_4',
        title: 'Cash balance',
        description: 'Total liquid operating cash reserves in operating accounts at week close.',
        type: 'currency',
        unit: '$',
        operator: '>=',
        target: 200000,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_amanda_weaver',
          name: 'Amanda WeaverY',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#8b5cf6',
        activeInChart: false,
        entries: {
          '2026-01-26': 255400, '2026-01-19': 245800, '2026-01-12': 241000, '2026-01-05': 236200,
          '2025-12-29': 231900, '2025-12-22': 220900, '2025-12-15': 189100, '2025-12-08': 232000,
          '2025-12-01': 220000, '2025-11-24': 213000, '2025-11-17': 203000, '2025-11-10': 195000, '2025-11-03': 210000
        }
      },
      {
        id: 'ms_5',
        title: 'Receivables days <30',
        description: 'Days sales outstanding (DSO) for invoices pending collection.',
        type: 'number',
        unit: 'N',
        operator: '<',
        target: 30,
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_savek_hermes',
          name: 'Savek AI',
          avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#06b6d4',
        activeInChart: false,
        entries: {
          '2026-01-26': 28, '2026-01-19': 29, '2026-01-12': 29, '2026-01-05': 29,
          '2025-12-29': 27, '2025-12-22': 28, '2025-12-15': 25, '2025-12-08': 26,
          '2025-12-01': 29, '2025-11-24': 32, '2025-11-17': 29, '2025-11-10': 28, '2025-11-03': 26
        }
      },
      {
        id: 'ms_6',
        title: 'Utilization rate',
        description: 'Team billable hours as a percentage of total capacity.',
        type: 'percentage',
        unit: '%',
        operator: 'range',
        target: '80 - 85',
        cadence: 'weekly',
        team: 'Leadership Team',
        teamBadge: 'LT',
        owner: {
          id: 'usr_founder_demo',
          name: 'Vlad',
          avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=64&h=64&fit=crop&crop=faces'
        },
        color: '#eab308',
        activeInChart: false,
        entries: {
          '2026-01-26': 84, '2026-01-19': 83, '2026-01-12': 82, '2026-01-05': 78,
          '2025-12-29': 81, '2025-12-22': 79, '2025-12-15': 84, '2025-12-08': 83,
          '2025-12-01': 82, '2025-11-24': 76, '2025-11-17': 81, '2025-11-10': 85, '2025-11-03': 82
        }
      }
    ]
  };
}


