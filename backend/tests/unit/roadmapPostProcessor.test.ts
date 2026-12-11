import {
  computeTimelineStats,
  postProcessRoadmap,
  stripPhasePrefix,
} from '../../src/integrations/ai/roadmapPostProcessor';

describe('roadmapPostProcessor', () => {
  test('stripPhasePrefix removes duplicated Phase N: prefixes', () => {
    expect(stripPhasePrefix('Phase 1: Product Discovery')).toBe('Product Discovery');
    expect(stripPhasePrefix('Phase 2 - Go-to-Market')).toBe('Go-to-Market');
    expect(stripPhasePrefix('Core Foundations')).toBe('Core Foundations');
  });

  test('postProcessRoadmap removes not_relevant skills and dedupes skills & resources across phases', () => {
    const raw = {
      phases: [
        {
          title: 'Phase 1: Product Strategy',
          durationWeeks: 4,
          skills: ['JavaScript', 'Product Strategy', 'User Research'],
          resources: [
            { title: 'Inspired', url: 'https://svpg.com', type: 'book', reason: 'PM fundamentals' },
          ],
          milestones: [{ title: 'Write a 1-page PRD', description: 'Draft a PRD for a feature.' }],
        },
        {
          title: 'Phase 2: Execution & GTM',
          durationWeeks: 4,
          skills: ['JavaScript', 'User Research', 'Go-to-Market'],
          resources: [
            { title: 'Inspired', url: 'https://svpg.com', type: 'book', reason: 'Duplicate resource' },
            { title: 'Mind the Product', url: 'https://www.mindtheproduct.com', type: 'article', reason: 'GTM' },
          ],
          milestones: [{ title: 'Launch Plan', description: 'Use Sales background for GTM.' }],
        },
      ],
      totalWeeks: 99,
      confidenceNote: 'Good fit',
      limitations: 'Self-paced',
    };

    const cleaned = postProcessRoadmap(raw, ['JavaScript']);

    expect(cleaned.phases[0].title).toBe('Product Strategy');
    expect(cleaned.phases[0].skills).toEqual(['Product Strategy', 'User Research']);
    expect(cleaned.phases[0].startWeek).toBe(1);
    expect(cleaned.phases[0].endWeek).toBe(4);

    expect(cleaned.phases[1].title).toBe('Execution & GTM');
    // JavaScript (not_relevant) and User Research (already in phase 1) are both removed
    expect(cleaned.phases[1].skills).toEqual(['Go-to-Market']);
    expect(cleaned.phases[1].resources).toHaveLength(1);
    expect(cleaned.phases[1].resources[0].title).toBe('Mind the Product');
    expect(cleaned.phases[1].startWeek).toBe(5);
    expect(cleaned.phases[1].endWeek).toBe(8);

    expect(cleaned.totalWeeks).toBe(8);
  });

  test('computeTimelineStats handles aggressive (6 weeks) vs on-track (6 months) target dates', () => {
    const sixWeeks = new Date(Date.now() + 6 * 7 * 24 * 60 * 60 * 1000);
    const aggressive = computeTimelineStats(sixWeeks, 12, 10);
    expect(aggressive.status).toBe('aggressive');
    expect(aggressive.availableWeeks).toBe(6);
    expect(aggressive.suggestedHoursPerWeek).toBe(20);
    expect(aggressive.message).toContain('aggressive');

    const sixMonths = new Date(Date.now() + 26 * 7 * 24 * 60 * 60 * 1000);
    const onTrack = computeTimelineStats(sixMonths, 12, 10);
    expect(onTrack.status).toBe('on_track');
    expect(onTrack.bufferWeeks).toBeGreaterThanOrEqual(13);
    expect(onTrack.message).toContain('on track');
  });
});
