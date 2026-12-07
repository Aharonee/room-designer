import { describe, expect, it } from 'vitest';
import { computePlanGeometry } from '@/core/plan/geometry';
import { checkAllProjectIssues } from '@/core/placement/fit';
import { ProjectSchema } from './schema';
import { PROJECT_TEMPLATES } from './templates';

describe('PROJECT_TEMPLATES', () => {
  it('defines at least six starter templates with unique ids', () => {
    const ids = PROJECT_TEMPLATES.map((t) => t.id);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const tpl of PROJECT_TEMPLATES) {
    it(`builds a valid, issue-free project for "${tpl.id}"`, () => {
      const project = tpl.create();
      expect(ProjectSchema.safeParse(project).success).toBe(true);

      for (const [key, inst] of Object.entries(project.instances)) {
        expect(inst.id).toBe(key);
        if (inst.kind === 'closet') {
          expect(project.closets[inst.defId]).toBeDefined();
        }
      }

      const geom = computePlanGeometry(project.plan);
      if (tpl.id !== 'blank') {
        expect(geom.rooms.length).toBeGreaterThanOrEqual(1);
      } else {
        expect(geom.rooms).toHaveLength(0);
      }

      const issues = checkAllProjectIssues(project, geom);
      const errors = issues.flatMap((item) => item.issues.filter((i) => i.level === 'error'));
      expect(errors).toEqual([]);
    });
  }
});
