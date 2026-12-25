@flow:ADM-PARTNER-KYC-DECIDE @role:admin @missing-ui
Feature: Decide final partner verification
  Background:
    Given I am signed in with the authorised admin role and open Partner verification

  Scenario: Eligible action
    When I approve a complete reviewed file pack with a reason
    Then verified access becomes eligible according to separate publication and commercial gates

  Scenario: Refusal or retry
    When a required item is invalid
    Then verification stays pending or correction requested

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
