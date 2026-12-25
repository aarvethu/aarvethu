@flow:STU-CONSENT-REVOKE @role:student @ui-verified
Feature: Revoke future sharing
  Background:
    Given I am signed in with the authorised student role and open Profile → consent centre

  Scenario: Eligible action
    When I revoke a guide or college permission
    Then new contact and assisted access stop and the request records revocation

  Scenario: Refusal or retry
    When a partner retries contact after revocation
    Then the data stays masked

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
