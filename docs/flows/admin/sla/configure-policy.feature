@flow:ADM-SLA-CONFIG @role:admin @ui-verified
Feature: Activate service-level policy
  Background:
    Given I am signed in with the authorised admin role and open SLA settings

  Scenario: Eligible action
    When I review timings, working calendar, version and effective date and publish
    Then new eligible tasks use the new version while old tasks retain their deadline

  Scenario: Refusal or retry
    When I change an active policy without authorisation
    Then no timing is altered

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
