@flow:ADM-NILA-REJECT @role:admin @ui-verified
Feature: Reject an unanswered NILA question
  As a Super Admin I want to reject a student question that does not need a published answer so that the queue stays clean.

  Background:
    Given I am signed in as a Super Admin and I open the "NILA Unanswered Queries" tab of the Admin console

  Scenario: Admin rejects a question
    Given a question is waiting under "NILA Unanswered Queries"
    When I choose "Reject"
    Then the question leaves the waiting list

  Scenario: Nothing waiting
    Given no questions are waiting
    Then I see "No pending NILA questions" and "Unmatched student questions appear here."

  Scenario: The decision fails
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the question stays waiting
