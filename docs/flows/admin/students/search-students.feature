@flow:ADM-STUDENT-VIEW @role:admin @ui-verified
Feature: Search and view students
  As a Super Admin I want to find a student and see their account so that I can help with account issues.

  Background:
    Given I am signed in as a Super Admin and I open the "Students" tab of the Admin console

  Scenario: Admin searches students
    Then I see the "Students" tab with the student list
    When I search by name or email
    Then only matching students are shown

  Scenario: Admin opens a student
    When I choose a student from the list
    Then I see their profile, status and activity
    And I see the account actions for that student

  Scenario: No students match
    Then the list shows an empty message
    And no error is shown
