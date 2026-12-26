@flow:GUIDE-SLA-VIEW @role:guide @ui-verified
Feature: View counselling deadlines
  Background:
    Given I am signed in with the authorised guide role and open SLA and tasks

  Scenario: Eligible action
    When I open my task list after valid lead delivery
    Then acknowledgement and counselling due times and breach states appear

  Scenario: Refusal or retry
    When I view an unrelated guide's tasks
    Then the data is hidden

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
