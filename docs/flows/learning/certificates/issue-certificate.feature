@flow:LEARN-CERT-ISSUE @role:learning @ui-verified
Feature: Issue eligible course certificate
  Background:
    Given I am signed in with the authorised learning role and open Completion

  Scenario: Eligible action
    When I record qualifying completion and issue the credential
    Then the student's certificate page contains issuer and verification ref

  Scenario: Refusal or retry
    When the requirements are unmet
    Then no certificate is fabricated

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
