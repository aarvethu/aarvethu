@flow:ADM-GUIDEVERIFY-CORRECTION @role:admin @ui-verified
Feature: Request a correction from a guide
  As a Super Admin I want to ask a guide to correct a document so that they can fix it and resubmit.

  Background:
    Given I am signed in as a Super Admin and I open the "Guide Verification" tab of the Admin console

  Scenario: Admin requests a correction
    Given I have opened a pending guide
    When I type the reason in "Decision note (required to reject or suspend)"
    And I choose "Request correction"
    Then the verification shows as "correction"
    And the guide sees the note and can resubmit

  Scenario: A note is needed
    When I choose "Request correction" without typing a note
    Then the button cannot be used
    And nothing is saved

  Scenario: The request fails
    Given the decision cannot be saved
    Then I see "Could not save the decision."
    And the guide stays pending
