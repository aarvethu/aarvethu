@flow:ADM-PARTNER-REQ-CONTACT @role:admin @ui-verified
Feature: Mark a college request contacted
  As a Super Admin I want to mark a partner request as contacted so that the team knows it was followed up.

  Background:
    Given I am signed in as a Super Admin and I open the "Partner Requests" tab of the Admin console

  Scenario: Admin marks a request contacted
    When I set a pending request to "Contacted"
    Then its status shows "Contacted"

  Scenario: Request is already contacted
    Then the status stays "Contacted"
    And no duplicate change is made

  Scenario: Changing status fails
    Given the status cannot be saved
    Then I see the reason in a message
    And the request stays "Pending"
