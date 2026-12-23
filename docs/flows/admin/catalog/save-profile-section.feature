@flow:ADM-SCHEMA-SECTION-SAVE @role:admin @ui-verified
Feature: Save a profile section
  As a Super Admin I want to save a section's title, subtitle and order so that the college profile shows it correctly.

  Background:
    Given I am signed in as a Super Admin and I open the "Profile Schema" tab of the Admin console

  Scenario: Admin edits and saves a section
    When I change a section's "Title" or "Subtitle"
    And I choose "Save section"
    Then I see "Section saved."

  Scenario: Admin includes a section in completion
    When I tick "included in completion %" for the section
    And I choose "Save section"
    Then the section counts toward the college's profile completion

  Scenario: Saving fails
    Given the section cannot be saved
    Then I see "Could not save."
    And my edits stay in the form
