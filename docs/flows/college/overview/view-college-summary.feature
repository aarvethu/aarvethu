@flow:COLL-OVERVIEW-VIEW @role:college @ui-verified
Feature: View the college overview summary
  As a college partner I want one summary of my profile, applications and score so that I know what needs attention.

  Background:
    Given I am signed in as a college partner and I open the "Overview" tab of the college console

  Scenario: College sees the overview
    Then I see "About this college", "Quick actions" and "Key information"
    And under "Key information" I see "Institution type", "Accreditation NAAC", "AARVETHU Score" and "Hostel facility"
    And I see "AARVETHU Value Insight" marked "Not a ranking" with "Estimated return on investment"
    And I see "Recent updates"

  Scenario: Not enough data for the insight
    Given my college has few verified cost and outcome values
    Then I see "Not enough verified cost and outcome data yet to compute a Value Insight."

  Scenario: No updates yet
    Then I see "No recent updates yet — they appear as admissions open, drives launch, or reviews arrive."

  Scenario: Visitor who is not a college partner
    Given I am signed out
    When I open the college console
    Then I am asked to sign in as a college partner
