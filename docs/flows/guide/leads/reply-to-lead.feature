@flow:GUIDE-LEAD-REPLY @role:guide @missing-ui
Feature: Record a meaningful lead reply
  Background:
    Given I am signed in with the authorised guide role and open My Students

  Scenario: Eligible action
    When I reply via the approved channel and record the contact
    Then the lead stage and SLA event update and the student is notified

  Scenario: Refusal or retry
    When the student has revoked access
    Then contact actions are refused

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
