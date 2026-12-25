@flow:STU-PROFILE-SAVE @role:student @ui-verified
Feature: Save profile changes
  As a student I want to save the details I edit so that colleges and guides see accurate information.

  Background:
    Given I am signed in as a student and I open the "My Profile" page

  Scenario: Student saves personal details
    When I edit a field such as "Full name", "Date of birth", "Gender (optional)", "Address", "State", "District", "City / Town" or "PIN code"
    And I choose "Save changes"
    Then I see "Profile saved."
    And my changes are shown in the section

  Scenario: Student saves academic details
    When I open "Academic Information" and edit "10th percentage (%)" or "10th passing year"
    And I choose "Save changes"
    Then I see "Profile saved."

  Scenario: Student saves preferences
    When I open "Preferences" and edit my preferred course or college choices
    And I choose "Save changes"
    Then I see "Profile saved."

  Scenario: Student skips optional preferences
    When I leave optional preferences blank and choose "Save changes"
    Then no paid lead is created
    And I can still explore colleges and guides

  Scenario: Saving fails
    Given the details cannot be saved
    When I choose "Save changes"
    Then I see the reason in a message
    And what I typed stays in the form
