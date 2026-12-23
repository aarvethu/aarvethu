@flow:ADM-GUIDEVERIFY-APPROVE @role:admin @ui-verified
Feature: Approve a guide verification
  As a Super Admin I want to approve a guide after checking their documents so that their profile can go live.

  Background:
    Given I am signed in as a Super Admin and I open the "Guide Verification" tab of the Admin console

  Scenario: Admin approves a guide
    Given I have opened a guide with a pending verification
    When I choose "Approve"
    Then the guide's verification shows as "approved"
    And the guide is told their profile is verified

  Scenario: Approval fails
    Given the decision cannot be saved
    Then I see "Could not save the decision."
    And the guide stays pending
