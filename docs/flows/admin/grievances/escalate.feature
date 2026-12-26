@flow:ADM-GRV-ESCALATE @role:admin @ui-verified
Feature: Review escalation
  Background:
    Given I am signed in with the authorised admin role and open Grievance oversight

  Scenario: Eligible action
    When I review an assigned unresolved case and record the authorised escalation
    Then the case has owner, deadline and auditable decision

  Scenario: Refusal or retry
    When the external authority integration is unavailable
    Then no direct government delivery is claimed

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
