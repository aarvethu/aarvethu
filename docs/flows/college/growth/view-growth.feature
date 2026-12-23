@flow:COLL-GROWTH-VIEW @role:college @ui-verified
Feature: View growth level and benefits
  As a college partner I want to see my growth level, the milestones I reached and what each level unlocks.

  Background:
    Given I am signed in as a college partner and I open the "Growth" tab of the college console

  Scenario: College sees its growth level
    Then I see "Growth Levels" with "Current level"
    And I see "Visibility milestones" with "Admissions made", "Confirmed admissions", "Milestone credits earned", "Spend on sponsored leads" and "Total leads"
    And I see "Level benefits" with "What each level unlocks" and the badges "Paid", "Current", "Unlocked" and "Locked"
    And I see "Tier matrix" and "Where you stand"

  Scenario: Benefits are not configured
    Then I see "No benefits configured yet."

  Scenario: Growth data cannot load
    Then I see "Growth tiers unavailable" and "The portal API is running an older release than this page. Retry after the latest API deploy is live."
