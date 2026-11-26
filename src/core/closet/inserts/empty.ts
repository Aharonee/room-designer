import type { InsertType } from '../types';

export const emptyInsert: InsertType = {
  id: 'empty',
  label: 'Empty',
  description: 'Open space',
  params: [],
  build: () => ({}),
};
