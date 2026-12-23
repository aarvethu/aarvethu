@flow:ADM-SCHEMA-FIELD-DISABLE @role:admin @ui-verified
Feature: Disable a profile form field
  As a Super Admin I want to disable a field so that it is no longer asked for in the profile form.

  Background:
    Given I am signed in as a Super Admin and I open the "Profile Schema" tab of the Admin console

  Scenario: Admin disables a field
    When I choose "Disable" on a field
    Then I see "Field disabled."
    And that field is no longer shown as an active field in the section

  Scenario: Disabling fails
    Given the field cannot be disabled
    Then I see "Could not save."
    And the field stays active
