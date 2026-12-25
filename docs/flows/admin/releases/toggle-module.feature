@flow:ADM-RELEASE-FLAG @role:admin @ui-verified
Feature: Enable a tested module
  Background:
    Given I am signed in with the authorised admin role and open Feature controls

  Scenario: Eligible action
    When I have release evidence, permission and approved policy and enable a module
    Then its permitted audience can use the real feature

  Scenario: Refusal or retry
    When a prerequisite or integration is missing
    Then the module remains disabled

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
