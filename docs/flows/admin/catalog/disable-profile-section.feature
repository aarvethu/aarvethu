@flow:ADM-SCHEMA-SECTION-DISABLE @role:admin @ui-verified
Feature: Disable a profile section
  As a Super Admin I want to disable a section so that it is hidden from the college profile form.

  Background:
    Given I am signed in as a Super Admin and I open the "Profile Schema" tab of the Admin console

  Scenario: Admin disables a section
    When I choose "Disable section" on a section
    Then I see "Section disabled."
    And the section shows as "Disabled"

  Scenario: Disabling fails
    Given the section cannot be disabled
    Then I see a message explaining the problem
    And the section stays active
