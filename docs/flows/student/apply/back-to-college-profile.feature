@flow:STU-APPLY-BACK-PROFILE @role:student @ui-verified
Feature: Return to the college profile
  As a student I want to go back to the college profile so that I can re-read details before continuing.

  Background:
    Given I am signed in as a student and I am on the application page

  Scenario: Student goes back from the wizard
    When I choose "Back to college profile"
    Then that college profile opens
    And the application draft is kept

  Scenario: Student goes back from a missing college
    Given the college could not be found
    When I choose "Back to college profile"
    Then the college profile link opens or the profile shows its usual missing message

  Scenario: Student resumes afterwards
    When I return to the Dashboard
    Then I see "Continue application"
    And choosing it reopens my draft
