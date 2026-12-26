@flow:COLL-GRV-VIEW @role:college @ui-verified
Feature: View routed college grievance
  Background:
    Given I am signed in with the authorised college role and open Academic Grievance

  Scenario: Eligible action
    When I open a student-consented ticket addressed to my college
    Then I see only the authorised ticket data, deadline and history

  Scenario: Refusal or retry
    When I open a restricted or another college case
    Then access is denied

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
