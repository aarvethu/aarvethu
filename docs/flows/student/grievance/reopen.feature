@flow:STU-GRV-REOPEN @role:student @ui-verified
Feature: Request follow-up
  Background:
    Given I am signed in with the authorised student role and open Academic Grievance → ticket

  Scenario: Eligible action
    When I disagree with a response and give a reason
    Then the ticket reopens or enters follow-up review, with history retained

  Scenario: Refusal or retry
    When I try to access another student's ticket
    Then no information is shown

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
