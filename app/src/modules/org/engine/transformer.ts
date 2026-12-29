/**
 * Transforms PMTool OrgSeats to/from Org-Engine JSON data formats
 */

import type { LayoutResult, OrgSeat } from '../types';

export interface OrgEnginePersoana {
  marca: string;
  nume: string;
  prenume: string;
  departament: string;
  compartiment: string;
  manager_direct?: string;
  functie_ro: string;
  functie_en: string;
}

export interface OrgEngineCerere {
  intrare: {
    persoane: OrgEnginePersoana[];
  };
  profil: {
    asezare: string;
    latime_card: number;
    campuri: {
      poza: boolean;
      nume: boolean;
      functie: boolean;
      marca: boolean;
      departament: boolean;
    };
  };
}

export function transformSeatsToEngineInput(seats: OrgSeat[], cardWidth = 240): OrgEngineCerere {
  const persoane: OrgEnginePersoana[] = seats.map((s) => ({
    marca: s.id,
    nume: s.id, // Use unique seat id as key to avoid name collisions
    prenume: '',
    departament: s.department || 'Leadership',
    compartiment: s.seatType || s.seat_type || 'Seat',
    manager_direct: s.parentSeatId || s.parent_seat_id || '',
    functie_ro: s.title,
    functie_en: s.assigneeName || s.assignee_name || (s.is_vacant ? 'Vacant Seat' : ''),
  }));

  return {
    intrare: { persoane },
    profil: {
      asezare: 'arbore_vertical',
      latime_card: cardWidth,
      campuri: {
        poza: true,
        nume: true,
        functie: true,
        marca: false,
        departament: true,
      },
    },
  };
}

export function transformEngineOutputToLayout(
  rawGeometrie: any,
  defaultWidth = 240,
  defaultHeight = 140
): LayoutResult {
  const cards = rawGeometrie.carduri || rawGeometrie.nodes || [];
  const links = rawGeometrie.legaturi || rawGeometrie.connectors || [];

  const nodes = cards.map((c: any) => ({
    id: c.marca || c.id,
    x: Math.round(c.x),
    y: Math.round(c.y),
    width: Math.round(c.latime || c.width || defaultWidth),
    height: Math.round(c.inaltime || c.height || defaultHeight),
  }));

  const connectors = links.map((l: any) => {
    const rawPoints = l.puncte || l.points || [];
    const points = rawPoints.map((p: any) => {
      if (Array.isArray(p)) {
        return { x: Math.round(p[0]), y: Math.round(p[1]) };
      }
      return { x: Math.round(p.x), y: Math.round(p.y) };
    });
    return {
      fromId: l.de_la_marca || l.fromId || '',
      toId: l.la?.marca || l.toId || '',
      points,
    };
  });

  return {
    nodes,
    connectors,
    totalWidth: Math.round(rawGeometrie.latime || rawGeometrie.totalWidth || 1000),
    totalHeight: Math.round(rawGeometrie.inaltime || rawGeometrie.totalHeight || 800),
    engineUsed: 'wasm',
  };
}
