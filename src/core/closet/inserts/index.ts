/**
 * Insert registry. To add a new insert type, create a file next to this one exporting an
 * `InsertType` and add it to the list below — the designer UI picks it up automatically.
 */
import type { InsertType } from '../types';
import { drawersInsert } from './drawers';
import { emptyInsert } from './empty';
import { rodInsert } from './rod';
import { shelvesInsert } from './shelves';

export const INSERT_TYPES: InsertType[] = [emptyInsert, shelvesInsert, rodInsert, drawersInsert];

const byId = new Map(INSERT_TYPES.map((t) => [t.id, t]));
export const getInsertType = (id: string): InsertType => byId.get(id) ?? emptyInsert;
