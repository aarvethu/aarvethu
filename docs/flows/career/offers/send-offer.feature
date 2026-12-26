@flow:CAREER-OFFER-SEND @role:career @ui-verified
Feature: Send an employment or internship offer
  Background:
    Given I am signed in with the authorised career role and open Offers

  Scenario: Eligible action
    When I enter actual role, compensation, start and expiry and submit
    Then the student can independently review and decide

  Scenario: Refusal or retry
    When the role or candidate is unauthorised
    Then no offer is issued

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
