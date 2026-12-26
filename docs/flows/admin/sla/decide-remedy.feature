@flow:ADM-SLA-REMEDY @role:admin @ui-verified
Feature: Decide approved SLA remedy
  Background:
    Given I am signed in with the authorised admin role and open SLA appeals

  Scenario: Eligible action
    When I review a verified breach and approved policy
    Then one authorised action is recorded and parties receive safe notice

  Scenario: Refusal or retry
    When no remedy policy or financial authorisation exists
    Then the breach stays logged but no money changes

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
