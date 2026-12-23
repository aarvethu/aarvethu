@flow:ADM-EXTERNAL-REJECT @role:admin @ui-verified
Feature: Reject an external admission
  As a Super Admin I want to reject an external admission claim that is not valid so that the college knows why.

  Background:
    Given I am signed in as a Super Admin and I open the "External Admissions" tab of the Admin console

  Scenario: Admin rejects a claim
    Given an external admission claim is waiting under "External Approvals"
    When I choose "View proof" to check it
    When I choose "Reject" and give a reason in "Decision reason (optional)"
    Then the claim is rejected and removed from the open list

  Scenario: The decision fails
    Given the rejection cannot be saved
    Then I see the reason in a message
    And the claim stays open
