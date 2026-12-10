import type { WasteType } from '../../waste-types.js';

/**
 * Basel's `art` labels (dataset 100096) mapped to binday waste types.
 * Papier and Karton are collected together in Basel, so "Papierabfuhr" is "Paper & carton".
 */
export const BASEL_WASTE_TYPES: Readonly<Record<string, WasteType>> = {
  Kehrichtabfuhr: 'household',
  Papierabfuhr: 'paper',
  Grünabfuhr: 'green',
  Metallabfuhr: 'metal',
  Grobsperrgut: 'bulky',
  Unbrennbares: 'inert',
  Häckseldienst: 'chipping',
};

export function mapBaselLabel(label: string): WasteType | undefined {
  return Object.hasOwn(BASEL_WASTE_TYPES, label) ? BASEL_WASTE_TYPES[label] : undefined;
}
