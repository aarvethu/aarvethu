@flow:GUIDE-CRM-CALL @role:guide @ui-verified
Feature: Log a call with a student
  As a guide I want to log a phone call so that the record of my work is complete.

  Background:
    Given I am signed in as a guide and I have opened one of my students

  Scenario: Guide logs a call
    When I choose the call action
    And I write what was discussed
    And I choose "Log work"
    Then I see "Call logged."
    And the call appears in the student timeline

  Scenario: Guide records a next follow-up
    When I enter a date in the follow-up field
    And I choose "Set the date"
    Then the student shows the new follow-up date

  Scenario: Clearing a follow-up
    When I clear the follow-up
    Then I see "Follow-up cleared."
    And the student no longer shows a due date
