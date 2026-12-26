@flow:COLL-SLA-VIEW @role:college @ui-verified
Feature: View decision and confirmation clocks
  Background:
    Given I am signed in with the authorised college role and open Application SLA

  Scenario: Eligible action
    When I open due and overdue applications
    Then both independent deadlines are displayed

  Scenario: Refusal or retry
    When student correction is pending with a recorded reason
    Then the remaining clock is paused without resetting

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
