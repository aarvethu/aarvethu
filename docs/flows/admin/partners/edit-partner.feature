@flow:ADM-PARTNER-EDIT @role:admin @ui-verified
Feature: Edit a landing partner
  As a Super Admin I want to edit a partner's title or website so that the landing page stays correct.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin edits a partner
    When I choose "Edit partner" on a partner
    Then I see a form with the current "Title" and "Website URL"
    When I make a change and choose "Save"
    Then I see "Partner updated."
    And the partner shows the new details

  Scenario: Admin cancels
    When I choose "Cancel"
    Then the form closes without saving

  Scenario: Invalid website
    When I type an invalid website
    Then I see the website error
    And "Save" cannot be used

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see "Could not update partner."
    And the partner stays as it was
