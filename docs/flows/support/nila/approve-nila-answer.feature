@flow:SUP-NILA-APPROVE @role:support @ui-verified
Feature: Approve and publish a NILA answer
  As a support user I want to approve an answer to an unanswered NILA question so that the student gets a verified reply.

  Background:
    Given I am signed in as a support user and I open the "NILA Unanswered Queries" tab of the support console

  Scenario: Support user publishes a verified answer
    Then I see the pending questions, or "No pending NILA questions" and "Unmatched student questions appear here."
    When I write "Verified answer (5–4000 characters)" and a "Category (optional)"
    And I approve it
    Then the student sees the "Verified answer" on their question

  Scenario: Answer is too short
    When I write fewer than 5 characters
    Then the answer is not published
    And I see what is needed

  Scenario: Publishing fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the question stays pending
