@flow:ADM-INCIDENT-IGNORE @role:admin @ui-verified
Feature: Ignore an incident
  As a Super Admin I want to ignore an incident that needs no action so that it leaves the open list.

  Background:
    Given I am signed in as a Super Admin and I open the "Incidents" tab of the Admin console

  Scenario: Admin ignores an incident
    Given I have opened an incident that is not ignored
    When I choose "Ignore"
    Then the incident's status becomes ignored
    And "Ignore" is no longer shown for it

  Scenario: An ignored incident
    Given I have opened an incident that is already ignored
    Then "Ignore" is not shown
