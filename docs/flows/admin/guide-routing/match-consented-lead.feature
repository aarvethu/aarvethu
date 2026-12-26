@flow:ADM-LEAD-MATCH @role:admin @ui-verified
Feature: Match a consented lead
  Background:
    Given I am signed in with the authorised admin role and open Lead routing rules

  Scenario: Eligible action
    When a qualified request matches a verified guide or college with available capacity
    Then the permitted recipient receives a masked preview

  Scenario: Refusal or retry
    When the request is exclusive or scope differs
    Then no second recipient or out-of-scope preview is created

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
