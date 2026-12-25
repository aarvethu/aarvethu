@flow:STU-CONSENT-GRANT @role:student @ui-verified
Feature: Authorise specific assistance
  Background:
    Given I am signed in with the authorised student role and open Guidance request → consent

  Scenario: Eligible action
    When I review recipient, purpose, fields, contact channel and duration and consent
    Then one scoped permission is saved and I get a request reference

  Scenario: Refusal or retry
    When I leave sharing consent unticked
    Then my contact is not delivered or charged

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
