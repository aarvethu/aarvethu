@flow:SUP-NILA-REJECT @role:support @ui-verified
Feature: Reject a NILA knowledge answer
  As a support user I want to reject an answer that is wrong or unsafe so that it is not shown to students.

  Background:
    Given I am signed in as a support user and I open the "NILA Unanswered Queries" tab of the support console

  Scenario: Support user rejects an answer
    When I choose "Reject" on a pending question
    Then the answer is not shown to students
    And the question leaves the pending list

  Scenario: Rejecting fails
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the question stays pending

  Scenario: No pending questions
    Then I see "No pending NILA questions"
