@flow:CAREER-INTERVIEW-SCHEDULE @role:career @ui-verified
Feature: Schedule an interview
  Background:
    Given I am signed in with the authorised career role and open Interviews

  Scenario: Eligible action
    When I choose a candidate, date, mode, venue or link and send
    Then the student receives a trackable interview notice

  Scenario: Refusal or retry
    When I omit required time or location
    Then no invitation is sent

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
