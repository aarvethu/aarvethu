@flow:STU-LEARN-CLAIM @role:student @ui-verified
Feature: Claim eligible learning offer
  Background:
    Given I am signed in with the authorised student role and open Learning Hub → Course offer

  Scenario: Eligible action
    When I redeem an eligible member offer
    Then one claim token is tied to my account, course and terms

  Scenario: Refusal or retry
    When the token is expired or reused
    Then redemption is denied

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
