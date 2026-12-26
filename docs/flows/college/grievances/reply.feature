@flow:COLL-GRV-REPLY @role:college @ui-verified
Feature: Reply to assigned grievance
  Background:
    Given I am signed in with the authorised college role and open Academic Grievance → ticket

  Scenario: Eligible action
    When I write a meaningful reply or request clarification
    Then the student receives a secure update and SLA is updated

  Scenario: Refusal or retry
    When I attempt to disclose private evidence publicly
    Then the action is refused

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
