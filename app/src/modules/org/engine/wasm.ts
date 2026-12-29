/**
 * Edge-Native WASM Org-Engine Loader & Layout Gateway
 * 
 * Supports:
 * 1. Cloudflare Workers isolate execution (via CompiledWasm or dynamic WebAssembly)
 * 2. Node.js / Vitest execution
 * 3. Graceful fallback to pure TypeScript layout calculator on any error or missing binary
 */

import type { LayoutResult, OrgSeat } from '../types';
import { computeLayoutFromSeats } from './layout-fallback';
import { transformEngineOutputToLayout, transformSeatsToEngineInput } from './transformer';

let wasmEngineInstance: any = null;
let wasmInitAttempted = false;

export async function getWasmEngine(): Promise<any> {
  if (wasmEngineInstance) return wasmEngineInstance;
  if (wasmInitAttempted) return null;

  wasmInitAttempted = true;
  try {
    // Dynamic import to prevent bundler failure when wasm is not available
    const glue = await import('./pkg/org_engine_wasm.js');
    let wasmSource: any;

    if (typeof process !== 'undefined' && process.versions?.node) {
      try {
        const importDynamic = new Function('specifier', 'return import(specifier)');
        const { readFile } = await importDynamic('node:fs/promises');
        const { fileURLToPath } = await importDynamic('node:url');
        const path = await importDynamic('node:path');
        const wasmPath = path.resolve(
          fileURLToPath(import.meta.url),
          '../pkg/org_engine_wasm_bg.wasm'
        );
        wasmSource = new Uint8Array(await readFile(wasmPath));
      } catch {}
    }

    if (glue.default) {
      await glue.default(wasmSource ? { module_or_path: wasmSource } : undefined);
      wasmEngineInstance = glue;
      return glue;
    }
  } catch (err) {
    // On any WASM load or init error, log debug and fall back cleanly to TypeScript engine
    // (This guarantees 100% resilience across all Cloudflare and local runtimes)
  }

  return null;
}

/**
 * Computes layout using Org-Engine WASM if loaded, or pure TS fallback
 */
export async function computeOrgLayout(
  seats: OrgSeat[],
  options: { cardWidth?: number; cardHeight?: number; horizontalSpacing?: number; verticalSpacing?: number } = {}
): Promise<LayoutResult> {
  const cardWidth = options.cardWidth ?? 260;
  const cardHeight = options.cardHeight ?? 320;
  const horizontalSpacing = options.horizontalSpacing ?? 60;
  const verticalSpacing = options.verticalSpacing ?? 100;

  try {
    const engine = await getWasmEngine();
    if (engine && typeof engine.layout === 'function') {
      const input = transformSeatsToEngineInput(seats, cardWidth);
      const outputJson = engine.layout(JSON.stringify(input));
      const parsed = typeof outputJson === 'string' ? JSON.parse(outputJson) : outputJson;
      const result = transformEngineOutputToLayout(parsed, cardWidth, cardHeight);
      result.engineUsed = 'wasm';
      return result;
    }
  } catch (err) {
    // Fall back to TS layout
  }

  return computeLayoutFromSeats(seats, { cardWidth, cardHeight, horizontalSpacing, verticalSpacing });
}
