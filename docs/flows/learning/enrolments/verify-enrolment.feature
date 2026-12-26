@flow:LEARN-ENROL-VERIFY @role:learning @ui-verified
Feature: Verify course enrolment
  Background:
    Given I am signed in with the authorised learning role and open Enrolments

  Scenario: Eligible action
    When I submit valid free enrolment or verified partner payment evidence
    Then the student receives access information and eligible invoice event once

  Scenario: Refusal or retry
    When I submit a mock or duplicate payment
    Then no paid status or additional fee occurs

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
