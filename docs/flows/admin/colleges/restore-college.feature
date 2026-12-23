@flow:ADM-COLLEGE-RESTORE @role:admin @ui-verified
Feature: Restore a suspended college
  As a Super Admin I want to restore a suspended college so that its listing works again.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin restores a college
    When I choose "Restore" on a suspended college
    Then the college is active again

  Scenario: College is not suspended
    Then "Restore" is not offered

  Scenario: Restoring fails
    Given the restore cannot be saved
    Then I see the reason in a message
    And the college stays suspended
