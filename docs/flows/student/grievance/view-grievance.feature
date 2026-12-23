@flow:STU-GRIEVANCE-VIEW @role:student @ui-verified
Feature: View a grievance and its attachment
  As a student I want to open my grievance and its evidence so that I can check what was recorded.

  Background:
    Given I am signed in as a student and I have at least one academic grievance

  Scenario: Student opens a grievance
    When I choose one of my grievances
    Then I see its subject, full description, the date raised and its current status
    And I see any reply from the officials

  Scenario: Grievance has an attached evidence file
    Given I attached a file when I raised the grievance
    Then I see the attachment and can open it to view

  Scenario: Grievance has been answered
    Given an official has resolved it
    Then I see the outcome next to "Resolution:"
