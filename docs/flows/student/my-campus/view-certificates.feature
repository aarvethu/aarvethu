@flow:STU-HUB-CERTS @role:student @ui-verified
Feature: View earned certificates
  Background:
    Given I am signed in with the authorised student role and open My Campus → Certificates

  Scenario: Eligible action
    When my certificate is issued and eligible
    Then I can see and verify my own record

  Scenario: Refusal or retry
    When I open another user's credential details
    Then private evidence stays hidden

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
