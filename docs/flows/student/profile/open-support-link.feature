@flow:STU-PROFILE-SUPPORT @role:student @ui-verified
Feature: Open support from the profile
  As a student I want a quick link to contact support from my profile so that I can get help about my account.

  Background:
    Given I am signed in as a student and I open the "My Profile" page

  Scenario: Student opens the support link
    When I find the link near my account settings
    Then I see "Contact Support ↗"
    When I choose "Contact Support ↗"
    Then the support page opens

  Scenario: Student still has account controls in view
    Then I see "Account Settings"
    And I see "Your account details and session controls." with the "Log out" button

  Scenario: Signed-out visitor
    Given I am signed out
    When I open the "My Profile" page
    Then I am asked to sign in as a student
