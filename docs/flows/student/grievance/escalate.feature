@flow:STU-GRV-ESCALATE @role:student @ui-verified
Feature: Request grievance escalation
  Background:
    Given I am signed in with the authorised student role and open Academic Grievance → ticket

  Scenario: Eligible action
    When I select a new destination and preview the fields before consenting
    Then the mediation or escalation request is tracked under the ticket

  Scenario: Refusal or retry
    When government forwarding is not enabled
    Then official guidance or Support referral is offered without a filed status

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
