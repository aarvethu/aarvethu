@flow:PUB-COMPARE-REMOVE @role:public @ui-verified
Feature: Remove a college from the comparison
  As a student I want to remove a college from the comparison so that only relevant choices remain.

  Background:
    Given I am signed in as a student and I open the "Compare" page with at least one college

  Scenario: Student removes a college
    When I choose "Remove from comparison"
    Then the college disappears from the comparison
    And I see "Removed from comparison."
    And I see an undo action "Undo"

  Scenario: Student restores the removed college
    When I choose "Undo"
    Then the college returns to the comparison
    And I see "Restored to comparison."

  Scenario: Removing fails
    Given the college cannot be removed
    Then I see "Could not update your comparison."
    And the college stays in the comparison
