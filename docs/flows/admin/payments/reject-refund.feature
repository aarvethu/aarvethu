@flow:ADM-REFUND-REJECT @role:admin @ui-verified
Feature: Reject a refund request
  As a Super Admin I want to reject a refund request so that an invalid claim is closed.

  Background:
    Given I am signed in as a Super Admin and I open the "Payments" tab of the Admin console

  Scenario: Admin rejects a refund
    When I choose "Reject" on a refund request and give the reason
    Then the refund is marked rejected
    And the student sees the decision

  Scenario: Request was already decided
    Then "Reject" is not offered

  Scenario: Rejecting fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the request stays pending
