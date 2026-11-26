import { buildCloset } from '@/core/closet/generate';
import { planGeometry } from '@/core/plan/geometry';
import { useProjectStore } from './projectStore';

export const useProject = () => useProjectStore((s) => s.project);
export const usePlan = () => useProjectStore((s) => s.project.plan);
export const useSettings = () => useProjectStore((s) => s.project.settings);
export const usePlanGeometry = () => planGeometry(usePlan());

export function useClosetBuild(defId: string | null) {
  const def = useProjectStore((s) => (defId ? s.project.closets[defId] : undefined));
  const materials = useProjectStore((s) => s.project.materials);
  return def ? buildCloset(def, materials) : null;
}
