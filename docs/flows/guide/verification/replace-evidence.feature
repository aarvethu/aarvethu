@flow:GUIDE-KYC-REPLACE @role:guide @missing-ui
Feature: Replace verification evidence
  Background:
    Given I am signed in with the authorised guide role and open Verification

  Scenario: Eligible action
    When I replace a rejected or outdated document with a valid file
    Then the old review is superseded and current file awaits review

  Scenario: Refusal or retry
    When the file is unsafe
    Then it is quarantined without a verified badge

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
