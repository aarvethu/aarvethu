@flow:AUTH-LOGOUT @role:public @ui-verified
Feature: Log out of the student account
  As a student I want to log out so that nobody else using this device can see my account.

  Background:
    Given I am signed in as a student and I open the "Profile" page

  Scenario: Student sees the account settings
    When I scroll to "Account Settings"
    Then I see "Your account details and session controls."
    And I see "Email", "Role", "Student ID" and "Account status" with my values
    And I see the "Log out" button

  Scenario: Student logs out
    When I choose "Log out"
    Then my session ends
    And I am taken to the landing page
    And opening a protected page now asks me to sign in

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Profile" page
    Then I am asked to sign in as a student
