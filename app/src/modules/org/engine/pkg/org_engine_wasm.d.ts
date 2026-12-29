/* tslint:disable */
/* eslint-disable */

/**
 * Retușurile de aliniere pentru cutiile alese.
 */
export function align(json: string): string;

/**
 * Catalogul de stil: profilul implicit, paletele, șabloanele, alinierile.
 */
export function catalog(): string;

/**
 * Ce oferă lista încărcată: niveluri, departamente, compartimente, entități.
 */
export function choices(json: string): string;

/**
 * Numai geometria (cutii, legături, grupuri, semnalări) — pentru randatori proprii:
 * DOM, canvas, o diagramă de accountability într-o aplicație de PM.
 */
export function layout(json: string): string;

/**
 * Randarea completă: SVG + geometrie + semnalări. Răspunsul e JSON-ul lui
 * [`api::Raspuns`].
 */
export function render(json: string): string;

/**
 * Numai SVG-ul, pentru cine îl pune direct în pagină sau îl trimite mai departe.
 */
export function render_svg(json: string): string;

/**
 * Căutarea în listă: oameni, compartimente, departamente, entități.
 */
export function search(json: string): string;

/**
 * Versiunea motorului, ca o planșă să poată fi legată de codul care a făcut-o.
 */
export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly align: (a: number, b: number) => [number, number, number, number];
    readonly catalog: () => [number, number, number, number];
    readonly choices: (a: number, b: number) => [number, number, number, number];
    readonly layout: (a: number, b: number) => [number, number, number, number];
    readonly render: (a: number, b: number) => [number, number, number, number];
    readonly render_svg: (a: number, b: number) => [number, number, number, number];
    readonly search: (a: number, b: number) => [number, number, number, number];
    readonly version: () => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
