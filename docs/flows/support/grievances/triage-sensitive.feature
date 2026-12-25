@flow:SUP-GRV-TRIAGE @role:support @ui-verified
Feature: Triage a sensitive report
  Background:
    Given I am signed in with the authorised support role and open Restricted grievances

  Scenario: Eligible action
    When I review my assigned safety case and record the safe next step
    Then only authorised staff see details and the student gets a safe notice

  Scenario: Refusal or retry
    When I send sensitive evidence to the college without consent
    Then the transfer is blocked

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
