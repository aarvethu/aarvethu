@flow:ADM-STUDENT-RESTORE @role:admin @ui-verified
Feature: Restore a suspended student
  As a Super Admin I want to restore a suspended student so that they can use the platform again.

  Background:
    Given I am signed in as a Super Admin and I open the "Students" tab of the Admin console

  Scenario: Admin restores a student
    Given a student is "Suspended"
    When I choose the restore action
    Then the student is active again

  Scenario: Student is not suspended
    Given the student is active
    Then the restore action is not offered

  Scenario: Restoring fails
    Given the restore cannot be saved
    Then I see the reason in a message
    And the student stays suspended
