@flow:ADM-STUDENT-SUSPEND @role:admin @ui-verified
Feature: Suspend a student account
  As a Super Admin I want to suspend a student account so that it cannot be used while an issue is reviewed.

  Background:
    Given I am signed in as a Super Admin and I open the "Students" tab of the Admin console

  Scenario: Admin suspends a student
    When I choose the suspend action on a student
    Then I confirm the suspension and give a reason
    And the student is marked "Suspended"

  Scenario: Suspended student signs in
    Given the student is suspended
    When the student tries to use the platform
    Then they are refused and told their account is suspended

  Scenario: Suspending fails
    Given the suspension cannot be saved
    Then I see the reason in a message
    And the student stays active
