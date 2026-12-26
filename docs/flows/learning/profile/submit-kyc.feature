@flow:LEARN-KYC-SUBMIT @role:learning @ui-verified
Feature: Submit learning provider evidence
  Background:
    Given I am signed in with the authorised learning role and open Verification

  Scenario: Eligible action
    When I upload registration, authority and claimed certificate issuer evidence
    Then my profile stays in review pending Super Admin decision

  Scenario: Refusal or retry
    When evidence is invalid
    Then publication remains unavailable

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
