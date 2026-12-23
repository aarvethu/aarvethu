@flow:PUB-COL-PROFILE-SAVE @role:public @ui-verified
Feature: Save a college to a shortlist
  As a visitor I want to save a college so that I can come back to it later.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Signed-out visitor can read the profile but not save it
    When I choose "Save"
    Then the college is not added to a shortlist while I am signed out
    And the button does not change to "Saved"

  Scenario: Student saves a college
    Given I am signed in as a student
    When I choose "Save"
    Then I see "College saved."
    And the button changes to "Saved"

  Scenario: Student removes a saved college
    Given I am signed in as a student and the college is saved
    When I choose "Saved"
    Then I see "Removed from saved colleges."
    And I see an undo action "Undo"
    And when I choose "Undo" the college is saved again
