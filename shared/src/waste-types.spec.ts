import { describe, expect, it } from 'vitest';
import { WASTE_TYPES, isWasteType } from './waste-types.js';

describe('waste types', () => {
  it('lists the seven types from the design system in display order', () => {
    expect(WASTE_TYPES).toEqual(['household', 'paper', 'green', 'metal', 'bulky', 'inert', 'chipping']);
  });

  it('recognises known types', () => {
    for (const type of WASTE_TYPES) expect(isWasteType(type)).toBe(true);
  });

  it('rejects unknown values', () => {
    for (const value of ['Papierabfuhr', '', 'PAPER', 7, null, undefined]) expect(isWasteType(value)).toBe(false);
  });
});
