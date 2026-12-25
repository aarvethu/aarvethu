@flow:SUP-PARTNER-KYC-REVIEW @role:support @missing-ui
Feature: Review partner evidence
  Background:
    Given I am signed in with the authorised support role and open Partner verification

  Scenario: Eligible action
    When I check the assigned evidence and enter a recommendation
    Then Super Admin receives a typed decision recommendation

  Scenario: Refusal or retry
    When I try to activate the verified partner myself
    Then no role permission changes

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
