/**
 * The waste types binday knows, in display order.
 * Providers map their own labels to these (docs/adr/0005-schedule-providers.md).
 */
export const WASTE_TYPES = ['household', 'paper', 'green', 'metal', 'bulky', 'inert', 'chipping'] as const;

export type WasteType = (typeof WASTE_TYPES)[number];

export function isWasteType(value: unknown): value is WasteType {
  return typeof value === 'string' && (WASTE_TYPES as readonly string[]).includes(value);
}
