/**
 * Standalone SVG Diagram Exporter for EOS Accountability Charts
 * 
 * Generates beautiful, vector-crisp standalone SVG diagrams adhering to
 * PMTool's Obsidian & Warm Amber dark luxury design system.
 */

import type { OrgChart, OrgSeat } from '../types';
import { computeLayoutFromSeats } from './layout-fallback';

export function exportChartToSvg(chart: OrgChart, seats: OrgSeat[]): string {
  const cardWidth = 260;
  const cardHeight = 160;
  const layout = computeLayoutFromSeats(seats, { cardWidth, cardHeight, horizontalSpacing: 50, verticalSpacing: 90 });

  const padding = 60;
  const totalWidth = layout.totalWidth + padding * 2;
  const totalHeight = layout.totalHeight + padding * 2 + 60; // Extra room for title header

  const seatMap = new Map<string, OrgSeat>(seats.map((s) => [s.id, s]));

  let connectorsSvg = '';
  for (const conn of layout.connectors) {
    if (!conn.points || conn.points.length < 2) continue;
    const pathData = conn.points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x + padding} ${p.y + padding + 60}`)
      .join(' ');

    connectorsSvg += `
      <path d="${pathData}" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" />
    `;
  }

  let cardsSvg = '';
  for (const node of layout.nodes) {
    const seat = seatMap.get(node.id);
    if (!seat) continue;

    const x = node.x + padding;
    const y = node.y + padding + 60;
    const title = escapeXml(seat.title || 'Untitled Seat');
    const assignee = escapeXml(seat.assigneeName || seat.assignee_name || (seat.is_vacant ? 'Open Seat' : 'Unassigned'));
    const department = escapeXml(seat.department || 'Leadership');
    const isVisionary = (seat.seatType || seat.seat_type) === 'visionary';
    const isIntegrator = (seat.seatType || seat.seat_type) === 'integrator';

    const borderColor = isVisionary ? '#fbbf24' : isIntegrator ? '#f59e0b' : '#374151';
    const badgeColor = isVisionary ? '#78350f' : isIntegrator ? '#92400e' : '#1f2937';
    const badgeTextColor = isVisionary || isIntegrator ? '#fef3c7' : '#9ca3af';

    let roles: string[] = [];
    if (Array.isArray(seat.roles)) {
      roles = seat.roles;
    } else if (typeof seat.roles === 'string') {
      try {
        roles = JSON.parse(seat.roles);
      } catch {
        roles = [];
      }
    }

    let rolesSvg = '';
    const visibleRoles = roles.slice(0, 5);
    visibleRoles.forEach((r, idx) => {
      const truncated = escapeXml(r.length > 32 ? r.slice(0, 30) + '…' : r);
      rolesSvg += `
        <text x="${x + 14}" y="${y + 78 + idx * 15}" font-family="system-ui, -apple-system, sans-serif" font-size="10" fill="#9ca3af">• ${truncated}</text>
      `;
    });

    cardsSvg += `
      <!-- Seat Card: ${seat.id} -->
      <g id="seat-${seat.id}">
        <!-- Drop shadow and card background -->
        <rect x="${x}" y="${y}" width="${cardWidth}" height="${cardHeight}" rx="10" ry="10" fill="#131b26" stroke="${borderColor}" stroke-width="${isVisionary || isIntegrator ? '2' : '1.5'}" filter="drop-shadow(0 4px 12px rgba(0,0,0,0.4))" />
        
        <!-- Department / Seat Type Badge -->
        <rect x="${x + 12}" y="${y + 12}" width="${Math.min(130, department.length * 7 + 16)}" height="18" rx="4" ry="4" fill="${badgeColor}" />
        <text x="${x + 20}" y="${y + 25}" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="600" fill="${badgeTextColor}">${department.toUpperCase()}</text>
        
        <!-- Seat Title -->
        <text x="${x + 14}" y="${y + 46}" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700" fill="#f3f4f6">${title}</text>
        
        <!-- Assignee Name -->
        <text x="${x + 14}" y="${y + 62}" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="500" fill="#fbbf24">${assignee}</text>
        
        <!-- Roles List -->
        ${rolesSvg}
      </g>
    `;
  }

  const chartTitle = escapeXml(chart.title || 'EOS Accountability Chart');
  const chartTypeBadge = chart.is_primary || chart.isPrimary ? 'Primary Chart' : 'Draft Scenario';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" style="background-color: #0b0f17;">
  <defs>
    <!-- Background Grid Pattern -->
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#1f2937" opacity="0.6" />
    </pattern>
  </defs>

  <!-- Background Layer -->
  <rect width="100%" height="100%" fill="#0b0f17" />
  <rect width="100%" height="100%" fill="url(#grid)" />

  <!-- Diagram Header -->
  <g transform="translate(${padding}, 40)">
    <text x="0" y="0" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="800" fill="#f3f4f6" letter-spacing="-0.5px">${chartTitle}</text>
    <rect x="${chartTitle.length * 12 + 15}" y="-16" width="100" height="20" rx="10" ry="10" fill="#2e1065" stroke="#7c3aed" stroke-width="1" />
    <text x="${chartTitle.length * 12 + 25}" y="-2" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="700" fill="#c4b5fd">${chartTypeBadge.toUpperCase()}</text>
  </g>

  <!-- Connectors Layer -->
  <g id="connectors">
    ${connectorsSvg}
  </g>

  <!-- Cards Layer -->
  <g id="cards">
    ${cardsSvg}
  </g>
</svg>`;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
