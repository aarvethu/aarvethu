import {branchesForDegree, courseDisplayName, coursesByDegree, degreesIn, isTaxonomyValue} from '../src/lib/course-taxonomy';
import type {CourseDefinition} from '../src/lib/course-taxonomy';

const defs: CourseDefinition[] = [
  {id: '1', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CS', level: 'ug', duration: '4 years', active: true, sort_order: 1},
  {id: '2', degree: 'B.Tech', branch: 'Mechanical Engineering', shortform: 'ME', level: 'ug', duration: '4 years', active: true, sort_order: 2},
  {id: '3', degree: 'B.E.', branch: 'Computer Science', shortform: 'CS', level: 'ug', duration: '4 years', active: true, sort_order: 3},
  {id: '4', degree: 'B.Tech', branch: 'Electrical Engineering', shortform: 'EE', level: 'ug', duration: '4 years', active: false, sort_order: 4},
];

describe('course taxonomy (migration 086 parity)', () => {
  it('courseDisplayName is the only course-name formula', () => {
    expect(courseDisplayName({degree: 'B.Tech', shortform: 'CS'})).toBe('B.Tech CS');
    expect(courseDisplayName({degree: 'B.Tech', shortform: ''})).toBe('B.Tech');
    expect(courseDisplayName({degree: '', shortform: 'CS'})).toBe('CS');
    expect(courseDisplayName({degree: '', shortform: ''})).toBe('');
  });

  it('degreesIn returns distinct ACTIVE degrees, sorted', () => {
    expect(degreesIn(defs)).toEqual(['B.E.', 'B.Tech']);
  });

  it('branchesForDegree are scoped to one degree and never fall back to all', () => {
    expect(branchesForDegree(defs, 'B.Tech')).toEqual(['Computer Science', 'Mechanical Engineering']);
    expect(branchesForDegree(defs, 'Unknown')).toEqual([]);
    // a retired definition (EE under B.Tech) is hidden too
    expect(branchesForDegree(defs, 'B.Tech')).not.toContain('Electrical Engineering');
  });

  it('isTaxonomyValue requires an active degree+branch pair', () => {
    expect(isTaxonomyValue(defs, 'B.Tech', 'Computer Science')).toBe(true);
    expect(isTaxonomyValue(defs, 'B.Tech', 'Electrical Engineering')).toBe(false);
    expect(isTaxonomyValue(defs, 'B.Tech', 'Bogus')).toBe(false);
  });

  it('coursesByDegree groups and sorts by shortform then degree', () => {
    const groups = coursesByDegree(defs);
    expect(groups.map(g => g.degree)).toEqual(['B.E.', 'B.Tech']);
    expect(groups[1].courses.map(c => c.shortform)).toEqual(['CS', 'ME']);
  });
});