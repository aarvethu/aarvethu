@flow:ADM-NILA-APPROVE @role:admin @ui-verified
Feature: Approve an unanswered NILA question
  As a Super Admin I want to approve and publish a verified answer to a student question so that NILA can use it.

  Background:
    Given I am signed in as a Super Admin and I open the "NILA Unanswered Queries" tab of the Admin console

  Scenario: Admin approves and publishes an answer
    Then I see the waiting questions under "NILA Unanswered Queries"
    When I write the answer in "Verified answer (5–4000 characters)"
    And I choose a "Category (optional)"
    And I choose "Approve and publish"
    Then the question is published with the answer and leaves the waiting list

  Scenario: Answer is missing or too short
    When I type fewer than 5 characters in "Verified answer (5–4000 characters)"
    Then "Approve and publish" cannot be used

  Scenario: Nothing waiting
    Given no questions are waiting
    Then I see "No pending NILA questions" and "Unmatched student questions appear here."

  Scenario: The decision fails
    Given the answer cannot be saved
    Then I see the reason in a message
    And the question stays waiting
