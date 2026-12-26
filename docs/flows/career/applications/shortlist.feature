@flow:CAREER-APP-SHORTLIST @role:career @ui-verified
Feature: Shortlist an applicant
  Background:
    Given I am signed in with the authorised career role and open Applicants

  Scenario: Eligible action
    When I select an eligible consented applicant and record the decision
    Then candidate receives an update and the stage history records it

  Scenario: Refusal or retry
    When I access an unconsented candidate
    Then access is denied

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
