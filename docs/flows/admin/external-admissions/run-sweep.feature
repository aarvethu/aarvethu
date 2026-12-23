@flow:ADM-EXTERNAL-SWEEP @role:admin @ui-verified
Feature: Automatic external admission sweep
  As a Super Admin I expect external admission claims to be swept automatically, so there is no Admin screen for it today.

  Background:
    Given I am signed in as a Super Admin and I open the "External Admissions" tab of the Admin console

  Scenario: No sweep button exists in the Admin console
    Given I am on the "External Admissions" tab
    Then I see no button or control to run the sweep myself
    And the sweep runs automatically in the background every 15 minutes

  Scenario: Automatic sweep runs
    Given the server is running
    Then the external admission sweep runs on its own about every 15 minutes
    And approved claims move forward without an admin action
