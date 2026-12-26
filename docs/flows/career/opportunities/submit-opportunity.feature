@flow:CAREER-OPP-SUBMIT @role:career @ui-verified
Feature: Submit an opportunity
  Background:
    Given I am signed in with the authorised career role and open Opportunities

  Scenario: Eligible action
    When I complete type, eligibility, compensation, vacancies, dates and selection terms
    Then the draft enters moderation

  Scenario: Refusal or retry
    When I require a student recruitment fee or omit compensation status
    Then publication is refused

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
