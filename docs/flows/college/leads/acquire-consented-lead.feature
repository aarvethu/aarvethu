@flow:COLL-LEAD-ACQUIRE @role:college @missing-ui
Feature: Acquire a college enquiry
  Background:
    Given I am signed in with the authorised college role and open Leads

  Scenario: Eligible action
    When I acquire an eligible request within my institution scope
    Then the lead appears in my queue and the approved charge is recorded once

  Scenario: Refusal or retry
    When I try to acquire another institution's request
    Then no disclosure or charge

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
