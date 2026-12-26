@flow:LEARN-OFFER-SUBMIT @role:learning @ui-verified
Feature: Submit a course offer
  Background:
    Given I am signed in with the authorised learning role and open Offers

  Scenario: Eligible action
    When I specify course, student eligibility, price, limits and expiry
    Then offer enters moderation before public display

  Scenario: Refusal or retry
    When the final price contradicts the disclosed discount
    Then submission is blocked

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
