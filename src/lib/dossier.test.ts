import { describe, expect, it } from 'vitest';
import { DOSSIER_PROFILE, DOSSIER_SPECS, flutedShiftFor, specForTool } from './dossier';

describe('dossier', () => {
  it('maps each technical dossier row to a unique live tool', () => {
    expect(DOSSIER_SPECS.map((s) => [s.label, s.toolId])).toEqual([
      ['Focus', 'localkey'],
      ['System', 'ideavault'],
      ['Math', 'calculator'],
    ]);
    expect(specForTool('localkey').label).toBe('Focus');
    expect(specForTool('ideavault').label).toBe('System');
    expect(specForTool('calculator').label).toBe('Math');
  });

  it('keeps fluted glass reactive light shifts subtle within 4px', () => {
    const parsePx = (v: string) => Math.abs(parseFloat(v));
    for (const toolId of ['localkey', 'ideavault', 'calculator'] as const) {
      const shift = flutedShiftFor(toolId);
      expect(parsePx(shift.x)).toBeLessThanOrEqual(4);
      expect(parsePx(shift.y)).toBeLessThanOrEqual(4);
    }
    expect(flutedShiftFor('ideavault')).not.toEqual(flutedShiftFor('localkey'));
    expect(flutedShiftFor('calculator')).not.toEqual(flutedShiftFor('localkey'));
  });

  it('includes applied science focus areas and hero copy in the bio profile', () => {
    expect(DOSSIER_PROFILE.eyebrowName).toBe('Cassandra Karpathy');
    expect(DOSSIER_PROFILE.eyebrowNote).toBe('Applied Science Notes');
    expect(DOSSIER_PROFILE.lead).toBe(
      'A personal suite of offline-first Python and TypeScript tools, turning math foundations and decision modeling into working software.',
    );
    expect(DOSSIER_PROFILE.focusAreas).toEqual([
      'Statistical Modeling',
      'Decision Intelligence',
      'Pricing & Risk',
      'Optimization',
    ]);
  });
});
