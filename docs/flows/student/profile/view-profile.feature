@flow:STU-PROFILE-VIEW @role:student @ui-verified
Feature: View profile sections
  As a student I want to see my profile details by section so that I can keep them complete and accurate.

  Background:
    Given I am signed in as a student and I open the "My Profile" page

  Scenario: Student sees the profile sections
    Then I see "Profile sections" on the side
    And I see "Personal Information", "Academic Information", "Preferences" and "KYC Documents" tabs
    And I see my completion percentage with a hint such as "Add academic details for better matches." or "Add preferences for better matches."
    And I see my name, email and the profile card

  Scenario: Student opens a section from the address
    When I open the page with the "Personal" tab chosen
    Then the Personal Information section is shown
    And "Personal" is highlighted

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "My Profile" page
    Then I am asked to sign in as a student
