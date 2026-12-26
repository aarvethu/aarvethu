@flow:STU-LEARN-BROWSE @role:student @ui-verified
Feature: Explore approved courses
  Background:
    Given I am signed in with the authorised student role and open Learning Hub

  Scenario: Eligible action
    When I filter by subject, level, mode or price
    Then only published live courses appear with actual terms

  Scenario: Refusal or retry
    When the catalogue is unavailable
    Then no sample course is shown

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
