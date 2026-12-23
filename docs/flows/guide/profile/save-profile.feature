@flow:GUIDE-PROFILE-SAVE @role:guide @ui-verified
Feature: Save the guide profile
  As a guide I want to keep my profile and preferences up to date so that students and leads match me well.

  Background:
    Given I am signed in as a guide and I open the "Profile" tab of the guide console

  Scenario: Guide saves profile details
    Then I see "Guide profile" with "Specialties (comma separated)", "Regions (comma separated)", "Languages spoken (comma separated)", "Experience years", "Default guidance fee (credits)" and "Lead preference"
    When I edit the fields and choose "Save profile"
    Then my details are saved and shown again

  Scenario: Guide changes lead preference
    When I choose "Priority" or return to "Standard"
    And I choose "Save profile"
    Then the new lead preference is saved

  Scenario: Saving fails
    Given the profile cannot be saved
    Then I see the reason in a message
    And my edits stay in the form

  Scenario: Guide is not signed in
    Given I am signed out
    When I open the guide console
    Then I am asked to sign in as a guide
