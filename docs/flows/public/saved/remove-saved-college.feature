@flow:PUB-SAVED-REMOVE @role:public @ui-verified
Feature: Remove a college from saved
  As a student I want to remove a college from my shortlist so that it only shows colleges I still care about.

  Background:
    Given I am signed in as a student and I open the "Saved Colleges" page with at least one college saved

  Scenario: Student removes a saved college
    When I choose the heart control on a saved college card
    Then the college is removed from the list
    And I see "Removed from saved colleges."
    And I see an undo action "Undo"

  Scenario: Student undoes the removal
    When I choose "Undo"
    Then the college appears in my saved list again

  Scenario: Student removes an unpublished college
    Given a saved college is now "Unpublished"
    When I choose "Remove"
    Then the unpublished entry disappears from my list

  Scenario: Removing the last saved college
    Given only one saved college remains
    When I remove it
    Then I see "No saved colleges" with "Tap the heart on any college to save it here for later."
