@flow:ADM-GUIDEVERIFY-REJECT @role:admin @ui-verified
Feature: Reject a guide verification
  As a Super Admin I want to reject a guide's verification with a reason so that they know why it was not accepted.

  Background:
    Given I am signed in as a Super Admin and I open the "Guide Verification" tab of the Admin console

  Scenario: Admin rejects a guide
    Given I have opened a pending guide
    When I type the reason in "Decision note (required to reject or suspend)"
    And I choose "Reject"
    Then the verification shows as "rejected"
    And the guide sees the reason

  Scenario: A note is needed
    When I choose "Reject" without typing a note
    Then the button cannot be used
    And nothing is saved

  Scenario: The rejection fails
    Given the decision cannot be saved
    Then I see "Could not save the decision."
    And the guide stays pending
