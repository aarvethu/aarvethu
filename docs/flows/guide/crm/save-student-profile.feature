@flow:GUIDE-CRM-PROFILE @role:guide @ui-verified
Feature: Save a student's profile details
  As a guide I want to save a student’s preferences and profile details so that I can guide them well.

  Background:
    Given I am signed in as a guide and I have opened one of my students

  Scenario: Guide saves profile details
    When I open "Student profile"
    And I fill the fields and choose "Save profile"
    Then I see "Profile fields saved."
    And the details stay shown in the profile

  Scenario: No details saved yet
    Then I see "No saved profile yet."

  Scenario: Saving fails
    Given the details cannot be saved
    Then I see "Could not save profile fields."
    And my entries stay in the form

  Scenario: Enrolments are read-only
    Then I see "Read-only enrollment" where the student is enrolled
    And those fields cannot be edited by me
