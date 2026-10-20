/** Active taxonomy for /course-definitions in the isolated mobile UI sandbox.
 * Mirrors catalog.course_definitions (migration 086): degree + branch identity,
 * shortform display name, closed level vocabulary. Update alongside the real
 * server seed; the Super-Admin Course Catalog console is the production writer. */
import type {CourseDefinition} from '@mobile/lib/course-taxonomy';

export const courseDefinitions: CourseDefinition[] = [
  {id: 'cd-btech-cse', degree: 'B.Tech', branch: 'Computer Science', shortform: 'CS', level: 'ug', duration: '4 years', active: true, sort_order: 1, offering_count: 1},
  {id: 'cd-btech-mech', degree: 'B.Tech', branch: 'Mechanical Engineering', shortform: 'ME', level: 'ug', duration: '4 years', active: true, sort_order: 2, offering_count: 0},
  {id: 'cd-btech-ece', degree: 'B.Tech', branch: 'Electronics & Communication', shortform: 'ECE', level: 'ug', duration: '4 years', active: true, sort_order: 3, offering_count: 1},
  {id: 'cd-btech-civil', degree: 'B.Tech', branch: 'Civil Engineering', shortform: 'CE', level: 'ug', duration: '4 years', active: true, sort_order: 4, offering_count: 0},
  {id: 'cd-be-cse', degree: 'B.E.', branch: 'Computer Science', shortform: 'CS', level: 'ug', duration: '4 years', active: true, sort_order: 5, offering_count: 0},
  {id: 'cd-sc-bio', degree: 'B.Sc', branch: 'Biology', shortform: 'BIO', level: 'ug', duration: '3 years', active: true, sort_order: 6, offering_count: 0},
  {id: 'cd-sc-physics', degree: 'B.Sc', branch: 'Physics', shortform: 'PHY', level: 'ug', duration: '3 years', active: true, sort_order: 7, offering_count: 0},
  {id: 'cd-ms-bio', degree: 'M.Sc', branch: 'Biology', shortform: 'BIO', level: 'pg', duration: '2 years', active: true, sort_order: 8, offering_count: 0},
  {id: 'cd-dipl-cs', degree: 'Diploma', branch: 'Computer Science', shortform: 'CS', level: 'diploma', duration: '3 years', active: true, sort_order: 9, offering_count: 0},
  {id: 'cd-ba-eng', degree: 'B.A.', branch: 'English', shortform: 'ENG', level: 'ug', duration: '3 years', active: true, sort_order: 10, offering_count: 0},
  {id: 'cd-bcom-acc', degree: 'B.Com', branch: 'Accounting', shortform: 'ACC', level: 'ug', duration: '3 years', active: true, sort_order: 11, offering_count: 0},
  {id: 'cd-retired-btech-ee', degree: 'B.Tech', branch: 'Electrical Engineering', shortform: 'EE', level: 'ug', duration: '4 years', active: false, sort_order: 99, offering_count: 0},
];

export const courseLevels = {ug: 'Undergraduate', pg: 'Postgraduate', diploma: 'Diploma', phd: 'Doctorate'};
export const courseLevelOrder = ['ug', 'pg', 'diploma', 'phd'];