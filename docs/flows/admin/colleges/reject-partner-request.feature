@flow:ADM-PARTNER-REQ-REJECT @role:admin @ui-verified
Feature: Reject a college request
  As a Super Admin I want to reject a partner request that is not suitable so that it is closed.

  Background:
    Given I am signed in as a Super Admin and I open the "Partner Requests" tab of the Admin console

  Scenario: Admin rejects a request
    When I choose a pending request and close it as rejected
    Then the request is no longer pending

  Scenario: Request is already closed
    Then no reject action is offered

  Scenario: Rejecting fails
    Given the status cannot be saved
    Then I see the reason in a message
    And the request stays pending
