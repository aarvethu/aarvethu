@flow:ADM-INCIDENT-REOPEN @role:admin @ui-verified
Feature: Reopen an incident
  As a Super Admin I want to reopen a resolved or ignored incident so that it is looked at again.

  Background:
    Given I am signed in as a Super Admin and I open the "Incidents" tab of the Admin console

  Scenario: Admin reopens an incident
    Given I have opened an incident that is resolved or ignored
    When I choose "Reopen"
    Then the incident's status becomes unresolved
    And it appears back in the open list

  Scenario: An open incident
    Given I have opened an incident that is already unresolved
    Then "Reopen" is not shown
