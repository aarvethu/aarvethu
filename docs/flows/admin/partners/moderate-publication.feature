@flow:ADM-PARTNER-PUBLISH @role:admin @missing-ui
Feature: Approve a partner listing
  Background:
    Given I am signed in with the authorised admin role and open Publication queue

  Scenario: Eligible action
    When I review verified claims and approved content version
    Then only the approved version becomes public

  Scenario: Refusal or retry
    When approval is attempted for an unverified or suspended partner
    Then listing stays hidden

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
