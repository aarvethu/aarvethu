@flow:STU-DASH-CONTINUE-DRAFT @role:student @ui-verified
Feature: Continue an unfinished application
  As a student I want to resume a draft application so that I do not have to start again.

  Background:
    Given I am signed in as a student with an unfinished application draft and I open the "Dashboard"

  Scenario: Student continues a draft
    When I see "Continue application" on the card
    And I choose it
    Then the application form opens at the saved step
    And my saved answers are still filled in

  Scenario: Student opens the application tracker instead
    When I choose "View all →" under "Your Applications"
    Then the "My Applications" page opens
    And the draft appears with its status

  Scenario: No draft is waiting
    Given I have no unfinished application
    Then I see "No applications yet" with "Start an application to track it here."
    And "Continue application" is not shown
