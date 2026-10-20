/** Deletable UI-only fixture registry. Only mockTransport imports this module. */
import {identityFixtures} from './identity.fixtures';
import {colleges} from './colleges.fixtures';
import {admissionsFixtures} from './applications.fixtures';
import {guideFixtures} from './guides.fixtures';
import {engagementFixtures} from './engagement.fixtures';
import {courseDefinitions, courseLevels, courseLevelOrder} from './taxonomy.fixtures';
export type {MockUser} from './identity.fixtures';
export type {College} from './colleges.fixtures';
export const state = {...identityFixtures, colleges, ...admissionsFixtures, ...guideFixtures, ...engagementFixtures, courseDefinitions, courseLevels, courseLevelOrder};
