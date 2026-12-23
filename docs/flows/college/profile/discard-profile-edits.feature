@flow:COLL-PROFILE-CANCEL @role:college @ui-verified
Feature: Discard profile edits
  As a college partner I want to cancel my edits so that unsaved changes do not get saved.

  Background:
    Given I am signed in as a college partner and I am editing a card on the "Profile" tab

  Scenario: College cancels edits on a card
    When I change a value and then choose "Cancel"
    Then the card returns to its read view
    And the saved value is shown again

  Scenario: College cancels and saves again
    When I choose "Edit" again
    Then the inputs show the last saved values
    And no discarded text is present

  Scenario: Changes are only written on save
    When I edit without choosing "Save changes"
    Then nothing is saved
    And the public profile still shows the old values
