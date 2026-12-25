@flow:GUIDE-CRM-CONVERT @role:guide @missing-ui
Feature: View verified conversion
  Background:
    Given I am signed in with the authorised guide role and open CRM

  Scenario: Eligible action
    When an assigned application is confirmed or external claim approved
    Then the lead becomes won once with verified reference and credit history

  Scenario: Refusal or retry
    When I manually mark an unverified admission won
    Then the system refuses

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
