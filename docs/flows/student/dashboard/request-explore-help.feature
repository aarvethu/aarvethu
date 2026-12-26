@flow:STU-EXPLORE-HELP @role:student @ui-verified
Feature: Request course assistance
  Background:
    Given I am signed in with the authorised student role and open Explore → Request guidance

  Scenario: Eligible action
    When I select a college and consent to a specified recipient
    Then the free request enters the qualified queue and shows status

  Scenario: Refusal or retry
    When I only browse or save colleges
    Then no billable lead is generated

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
