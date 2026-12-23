@flow:ADM-SCHEMA-FIELD-ADD @role:admin @ui-verified
Feature: Add a profile form field
  As a Super Admin I want to add a field to a college profile section so that colleges can fill in that detail.

  Background:
    Given I am signed in as a Super Admin and I open the "Profile Schema" tab of the Admin console

  Scenario: Admin opens the Profile Form Builder
    Then I see "Profile Form Builder"
    And I see each section with its fields

  Scenario: Admin adds a new field
    When I choose "Add field" in a section
    Then a new empty field appears in that section
    And I see inputs for its label, input type and length limits
    And I see the options "required (save gate)", "counts toward completion", "has minimum limit" and "has maximum limit"

  Scenario: Adding a field fails
    Given the new field cannot be added
    Then I see "Could not add field."
    And the section keeps its previous fields
