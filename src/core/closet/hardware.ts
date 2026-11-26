import type { HardwareId } from './types';

export const HARDWARE: Record<HardwareId, { label: string; unit: 'pcs' | 'm' }> = {
  hinge: { label: 'Hinge', unit: 'pcs' },
  handle: { label: 'Handle', unit: 'pcs' },
  'drawer-runner': { label: 'Drawer runner (pair)', unit: 'pcs' },
  rod: { label: 'Hanging rod', unit: 'm' },
  'rod-support': { label: 'Rod support', unit: 'pcs' },
  'shelf-pin': { label: 'Shelf pin', unit: 'pcs' },
  'sliding-track': { label: 'Sliding door track', unit: 'm' },
  'sliding-kit': { label: 'Sliding door roller kit', unit: 'pcs' },
  'pull-out-basket': { label: 'Pull-out wire basket', unit: 'pcs' },
  'trouser-rack': { label: 'Pull-out trouser rack', unit: 'pcs' },
};

export const hingesForDoorHeight = (h: number): number => (h < 1000 ? 2 : h < 1600 ? 3 : h < 2100 ? 4 : 5);
