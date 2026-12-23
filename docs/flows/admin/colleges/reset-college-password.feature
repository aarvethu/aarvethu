@flow:ADM-COLLEGE-RESET-PW @role:admin @ui-verified
Feature: Reset a college account password
  As a Super Admin I want to reset a college account password so that the college can sign in again.

  Background:
    Given I am signed in as a Super Admin and I open the "College Management" tab of the Admin console

  Scenario: Admin resets the password
    When I choose "Reset password" on a college
    Then I see the "One-time credentials" shown once
    And the new password works for signing in as that college

  Scenario: Reset fails
    Given the reset cannot be completed
    Then I see the reason in a message
    And the old password stays

  Scenario: College is not found
    Then "Reset password" is not offered
