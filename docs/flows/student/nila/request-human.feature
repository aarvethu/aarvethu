@flow:STU-NILA-HUMAN @role:student @ui-verified
Feature: Send an unanswered question for review
  Background:
    Given I am signed in with the authorised student role and open NILA AI

  Scenario: Eligible action
    When I agree to send a redacted unmatched question
    Then I receive my own pending reference

  Scenario: Refusal or retry
    When I refuse permission
    Then no review record is submitted

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
