@flow:STU-PROFILE-CANCEL @role:student @ui-verified
Feature: Discard unsaved profile edits
  As a student I want to cancel my edits so that unsaved changes do not linger.

  Background:
    Given I am signed in as a student and I am editing a section on the "My Profile" page

  Scenario: Student cancels edits
    When I change a field and then choose "Cancel"
    Then my unsaved changes are discarded
    And the section shows my last saved details again

  Scenario: Student moves to another section without saving
    When I edit a field and choose another section tab without saving
    Then the saved values for that section are shown
    And the unsaved edits are gone

  Scenario: Saving after cancelling
    When I choose "Save changes" after cancelling
    Then the saved values are sent again unchanged
    And I see "Profile saved."
