@flow:GUIDE-CRM-STAGE @role:guide @ui-verified
Feature: Move a student to another stage
  As a guide I want to move a student through the guidance stages so that their progress is tracked correctly.

  Background:
    Given I am signed in as a guide and I have opened one of my students

  Scenario: Guide moves a student to the next stage
    When I choose a stage under "Move stage"
    Then the student moves to that stage
    And the student list shows the new phase

  Scenario: Student is already in a closed stage
    Given the student is "Won" or "Lost"
    Then I see "This student's guidance is closed."
    And the stage cannot be changed

  Scenario: Moving fails
    Given the stage cannot be changed
    Then I see "Could not move the student."
    And the stage stays as it was
