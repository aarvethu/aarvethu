@flow:STU-HUB-BENEFITS @role:student @ui-verified
Feature: View eligible current benefits
  Background:
    Given I am signed in with the authorised student role and open My Campus → Benefits

  Scenario: Eligible action
    When I have verified membership and an active offer
    Then I see actual terms and can use the authorised claim action

  Scenario: Refusal or retry
    When a benefit is not live or I lack eligibility
    Then the benefit is hidden or marked unavailable

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
