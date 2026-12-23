@flow:ADM-REFUND-APPROVE @role:admin @ui-verified
Feature: Approve a refund request
  As a Super Admin I want to approve a refund request so that the student gets the money promised.

  Background:
    Given I am signed in as a Super Admin and I open the "Payments" tab of the Admin console

  Scenario: Admin approves a refund
    When I choose "Approve" on a refund request
    Then the refund is marked approved
    And the student sees the approval in their application

  Scenario: Request was already decided
    Then "Approve" is not offered

  Scenario: Approving fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the request stays pending
