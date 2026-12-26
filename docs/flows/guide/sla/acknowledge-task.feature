@flow:GUIDE-SLA-ACK @role:guide @ui-verified
Feature: Acknowledge assigned assistance
  Background:
    Given I am signed in with the authorised guide role and open SLA and tasks

  Scenario: Eligible action
    When I provide a genuine response within the timer
    Then the acknowledgement task completes and counselling timer is unchanged

  Scenario: Refusal or retry
    When I send repeated empty acknowledgements
    Then the deadline is not reset

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
