@flow:COLL-KYC-SUBMIT @role:college @missing-ui
Feature: Submit institutional evidence
  Background:
    Given I am signed in with the authorised college role and open Compliance

  Scenario: Eligible action
    When I upload current registration, affiliation and authority and accept the agreement
    Then the evidence case enters review and paid/publish gates stay closed

  Scenario: Refusal or retry
    When a required file is missing or invalid
    Then the relevant field shows the correction

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
