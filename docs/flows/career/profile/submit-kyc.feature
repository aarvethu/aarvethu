@flow:CAREER-KYC-SUBMIT @role:career @ui-verified
Feature: Submit employer evidence
  Background:
    Given I am signed in with the authorised career role and open Verification

  Scenario: Eligible action
    When I upload enterprise and representative authority plus recruiter mandate if applicable
    Then review case appears and no candidate access is released

  Scenario: Refusal or retry
    When I omit mandatory authority evidence
    Then submission is refused

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
