@flow:ADM-PARTNER-REQ-APPROVE @role:admin @ui-verified
Feature: Approve a college request
  As a Super Admin I want to approve a college partner request so that the request is marked handled.

  Background:
    Given I am signed in as a Super Admin and I open the "Partner Requests" tab of the Admin console

  Scenario: Admin approves a request
    When I choose a "Pending" request
    And I set its status to "Approved"
    Then the request shows as "Approved"

  Scenario: Request is already approved
    Then the approve action is not offered

  Scenario: Approving fails
    Given the status cannot be saved
    Then I see the reason in a message
    And the status stays "Pending"
