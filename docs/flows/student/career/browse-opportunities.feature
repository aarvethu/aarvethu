@flow:STU-CAREER-BROWSE @role:student @ui-verified
Feature: Explore published opportunities
  Background:
    Given I am signed in with the authorised student role and open Career Hub

  Scenario: Eligible action
    When I filter by skill, type, mode or location
    Then approved openings show eligibility, stipend or salary and deadline

  Scenario: Refusal or retry
    When the service is unavailable
    Then no fake role or placement is displayed

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
