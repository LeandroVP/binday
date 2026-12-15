import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type Pickup,
  type SupplementFile,
  type ZoneKey,
  supplementFileSchema,
  supplementPickups,
} from '@binday/shared';

export interface SupplementSet {
  providerId: string;
  files: number;
  pickupsByZone: Map<ZoneKey, Pickup[]>;
}

export interface LoadedSupplements {
  sets: SupplementSet[];
  /** Files that could not be read or failed validation; they are skipped and reported. */
  invalid: { file: string; message: string }[];
}

/** Reads every `*.json` below `directory` (a missing directory means no supplements). */
export async function loadSupplements(directory: string): Promise<LoadedSupplements> {
  const files: string[] = [];
  try {
    for (const entry of await readdir(directory, { recursive: true })) {
      if (entry.endsWith('.json')) files.push(entry);
    }
  } catch (error) {
    if ((error as { code?: string }).code !== 'ENOENT') throw error;
  }

  const valid: SupplementFile[] = [];
  const invalid: LoadedSupplements['invalid'] = [];
  for (const file of files.sort()) {
    try {
      const parsed = supplementFileSchema.safeParse(JSON.parse(await readFile(join(directory, file), 'utf8')));
      if (parsed.success) valid.push(parsed.data);
      else invalid.push({ file, message: parsed.error.issues[0]?.message ?? 'invalid' });
    } catch (error) {
      invalid.push({ file, message: (error as Error).message });
    }
  }
  return { sets: toSupplementSets(valid), invalid };
}

/** Combines the files of each provider into one list of pickups per zone. */
export function toSupplementSets(files: readonly SupplementFile[]): SupplementSet[] {
  const byProvider = new Map<string, SupplementSet>();
  for (const file of files) {
    const set = byProvider.get(file.providerId) ?? { providerId: file.providerId, files: 0, pickupsByZone: new Map() };
    set.files += 1;
    for (const [zone, pickups] of supplementPickups(file)) {
      set.pickupsByZone.set(zone, [...(set.pickupsByZone.get(zone) ?? []), ...pickups]);
    }
    byProvider.set(file.providerId, set);
  }
  return [...byProvider.values()];
}
