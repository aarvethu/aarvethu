@flow:GUIDE-CRM-COMPLETE @role:guide @ui-verified
Feature: Mark guidance as complete
  As a guide I want to mark a student’s guidance as complete so that it closes cleanly.

  Background:
    Given I am signed in as a guide and I have opened an active student

  Scenario: Guide completes guidance
    When I choose "Guidance completed."
    Then I see "Guidance completed."
    And the student leaves my active list

  Scenario: Completing fails
    Given the guidance cannot be completed
    Then I see "Could not complete guidance."
    And the student stays active

  Scenario: Student is already closed
    Given the student is already closed
    Then I see "This student's guidance is closed."
    And the completion action is not available
