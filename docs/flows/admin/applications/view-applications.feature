@flow:ADM-APPS-VIEW @role:admin @ui-verified
Feature: View all applications
  As a Super Admin I want to see applications across colleges so that I can investigate a dispute or a delay.

  Background:
    Given I am signed in as a Super Admin and I open the "Applications" tab of the Admin console

  Scenario: Admin sees all applications
    Then I see every application with its college, student and current status
    And I can search and filter the list

  Scenario: No applications match
    Then the list shows an empty message
    And no error is shown

  Scenario: Opening one application
    When I choose an application
    Then I see its details, timeline and payments
