@flow:ADM-SCHEMA-FIELD-SAVE @role:admin @ui-verified
Feature: Save a profile form field
  As a Super Admin I want to save a field definition so that the college editor and public profile use it.

  Background:
    Given I am signed in as a Super Admin and I open the "Profile Schema" tab of the Admin console

  Scenario: Admin edits and saves a field
    When I change a field's "Label" or "Input type"
    And I choose "Save field"
    Then I see "Field saved."

  Scenario: Admin marks a field as required
    When I tick "required (save gate)"
    And I choose "Save field"
    Then colleges must fill this field before saving their profile

  Scenario: Saving fails
    Given the change cannot be saved
    Then I see "Could not save."
    And my edits stay in the form
