@flow:SUP-GRIEVANCE-RESOLVE @role:support @ui-verified
Feature: Resolve an academic grievance
  As a support user I want to record a decision on an academic grievance so that the student gets an answer.

  Background:
    Given I am signed in as a support user and I open the "Grievances" tab of the support console

  Scenario: Support user resolves a grievance
    Then I see the academic grievances with their status
    When I open one and write a "Resolution / review note (required to resolve or close)"
    And I save the resolution
    Then the grievance is marked resolved
    And the student sees "Resolution:" with my note

  Scenario: No grievances or no filter match
    Then I see "No academic grievances" or "Nothing matches this filter."
    And no action is available

  Scenario: Note is required
    When I try to resolve without a note
    Then the change is refused
    And the grievance stays open
