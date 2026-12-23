@flow:ADM-INCIDENT-RESOLVE @role:admin @ui-verified
Feature: Mark an incident resolved
  As a Super Admin I want to mark an incident resolved once it is fixed so that the open count is accurate.

  Background:
    Given I am signed in as a Super Admin and I open the "Incidents" tab of the Admin console

  Scenario: Admin resolves an incident
    Given I have opened an incident that is not yet resolved
    When I choose "Mark resolved"
    Then the incident's status becomes resolved
    And "Mark resolved" is no longer shown for it

  Scenario: An already resolved incident
    Given I have opened an incident that is already resolved
    Then "Mark resolved" is not shown
