@flow:CAREER-JOIN-VERIFY @role:career @ui-verified
Feature: Verify candidate joining
  Background:
    Given I am signed in with the authorised career role and open Joining

  Scenario: Eligible action
    When I record genuine joining evidence for an accepted offer
    Then a verified joining count is updated once

  Scenario: Refusal or retry
    When I mark a shortlist as joined without evidence
    Then conversion does not increase

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
