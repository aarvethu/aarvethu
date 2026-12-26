@flow:ADM-NILA-KB-PUBLISH @role:admin @ui-verified
Feature: Publish a reviewed NILA answer
  Background:
    Given I am signed in with the authorised admin role and open NILA knowledge base

  Scenario: Eligible action
    When I verify answer, official source if needed, language, tab and safety and approve
    Then the version becomes available to student-only retrieval

  Scenario: Refusal or retry
    When the source is stale, answer exposes partner data or no review occurred
    Then publication stays blocked

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
