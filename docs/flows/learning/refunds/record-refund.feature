@flow:LEARN-REFUND-RECORD @role:learning @ui-verified
Feature: Record course refund
  Background:
    Given I am signed in with the authorised learning role and open Refunds

  Scenario: Eligible action
    When I reconcile the provider refund against the enrolment
    Then the student status and applicable success fee adjustment update once

  Scenario: Refusal or retry
    When no verified refund exists
    Then no ledger adjustment occurs

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
