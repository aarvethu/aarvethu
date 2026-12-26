@flow:STU-SLA-STATUS @role:student @ui-verified
Feature: View application progress
  Background:
    Given I am signed in with the authorised student role and open My applications

  Scenario: Eligible action
    When my complete application awaits a college decision
    Then I see the expected response time and overdue help

  Scenario: Refusal or retry
    When the time is exceeded
    Then I see escalation and no automatic admission or charge

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
